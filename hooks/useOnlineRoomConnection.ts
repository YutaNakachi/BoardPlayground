"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { usePlayPage } from "@/components/play/PlayPageContext";
import type { GameState } from "@/lib/online/moves";
import { createCoalescedRunner } from "@/lib/online/refresh-coalescer";
import { isOnlineSecretGame } from "@/lib/online/secret-games";
import { parseRoomStateRow, realtimeHintNeedsRefetch } from "@/lib/online/sync-game-state";
import type { RoomInfo, RoomStatus } from "@/lib/online/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  CONNECTION_LOST_GRACE_MS,
  CONNECTION_LOST_NOTICE,
  disconnectedSeats,
  seatsFromPresenceState,
  setOnlineConnectionNotice,
} from "@/lib/online/connection-notice";

type Params = {
  gameSlug: string;
  phase: "idle" | RoomStatus;
  room: RoomInfo | null;
  mySeat: number;
  roomRef: RefObject<RoomInfo | null>;
  mySeatRef: RefObject<number>;
  versionRef: RefObject<number>;
  pendingMoveRef: RefObject<boolean>;
  refreshRoom: (roomId: string) => Promise<unknown>;
  applyRemoteGameState: (state: GameState, version: number, currentPlayer: number | null) => boolean;
};

export function useOnlineRoomConnection({
  gameSlug,
  phase,
  room,
  mySeat,
  roomRef,
  mySeatRef,
  versionRef,
  pendingMoveRef,
  refreshRoom,
  applyRemoteGameState,
}: Params) {
  const { registerPlayExit } = usePlayPage();
  /** Realtime Presence で接続中の席（null = まだ分からない / Realtime なし） */
  const [presence, setPresence] = useState<{
    roomId: string;
    seats: number[];
  } | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const realtimeCleanupRef = useRef<(() => void) | undefined>(undefined);
  const channelRef = useRef<RealtimeChannel | null>(null);

  /**
   * 相手へ「状態が進んだ」合図だけを送る。
   * ブロードキャストは偽装できるため、受け手は中身を使わず API から取り直す。
   */
  const broadcastGameState = useCallback(
    (remoteVersion: number) => {
      const channel = channelRef.current;
      if (!channel) return;
      void channel.send({
        type: "broadcast",
        event: "room_state",
        payload: { version: remoteVersion },
      });
    },
    []
  );

  const clearRealtime = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    realtimeCleanupRef.current?.();
    realtimeCleanupRef.current = undefined;
    channelRef.current = null;
    pendingMoveRef.current = false;
    setOnlineConnectionNotice(null);
  }, [pendingMoveRef]);

  /** 設定変更の合図だけを送る（受け手は API から取り直す） */
  const broadcastGameOptions = useCallback(
    () => {
      const channel = channelRef.current;
      if (!channel) return;
      void channel.send({
        type: "broadcast",
        event: "room_options",
        payload: {},
      });
    },
    []
  );

  const startPoll = useCallback(
    (roomId: string, options?: { playingFallback?: boolean }) => {
      if (pollRef.current) return;
      const intervalMs = isOnlineSecretGame(gameSlug)
        ? 400
        : options?.playingFallback
          ? 2500
          : 1000;
      pollRef.current = setInterval(() => {
        void refreshRoom(roomId).catch(() => undefined);
      }, intervalMs);
    },
    [refreshRoom, gameSlug]
  );

  const subscribeRealtime = useCallback(
    (roomId: string) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        startPoll(roomId);
        return;
      }

      // room_state only: it is the sole table in supabase_realtime publication.
      // Broadcast（誰でも送れる）は API を取り直す合図だけに使う。
      // postgres_changes は DB 由来なので形を検証して適用する。
      const hintRefresh = createCoalescedRunner(() => refreshRoom(roomId));
      const applyRow = (raw: unknown) => {
        if (roomRef.current?.id !== roomId) return;
        const row = parseRoomStateRow(raw);
        if (
          !row ||
          (roomRef.current && isOnlineSecretGame(roomRef.current.gameSlug))
        ) {
          hintRefresh();
          return;
        }
        applyRemoteGameState(row.state, row.version, row.currentPlayer);
      };

      const channel = supabase
        .channel(`room-${roomId}`, {
          config: { broadcast: { ack: false, self: false } },
        })
        .on("broadcast", { event: "room_options" }, () => {
          hintRefresh();
        })
        .on("broadcast", { event: "room_state" }, ({ payload }) => {
          if (realtimeHintNeedsRefetch(payload, versionRef.current)) {
            hintRefresh();
          }
        })
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "room_state",
            filter: `room_id=eq.${roomId}`,
          },
          (payload) => {
            applyRow(payload.new);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "room_state",
            filter: `room_id=eq.${roomId}`,
          },
          (payload) => {
            applyRow(payload.new);
          }
        )
        // Presence: 相手の接続切れを TurnBanner に出す（表示用のヒント。認証には使わない）
        .on("presence", { event: "sync" }, () => {
          setPresence({
            roomId,
            seats: seatsFromPresenceState(channel.presenceState()),
          });
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED" && mySeatRef.current >= 0) {
            void channel.track({ seat: mySeatRef.current });
          }
        });

      channelRef.current = channel;

      realtimeCleanupRef.current = () => {
        channelRef.current = null;
        void supabase.removeChannel(channel);
      };
    },
    [applyRemoteGameState, mySeatRef, refreshRoom, roomRef, startPoll, versionRef]
  );

  useEffect(() => {
    return registerPlayExit(clearRealtime);
  }, [registerPlayExit, clearRealtime]);

  useEffect(() => {
    return clearRealtime;
  }, [clearRealtime]);

  // 待機・終局: room / game_options は Realtime 外のためポーリング（先攻変更の同期など）
  useEffect(() => {
    if (phase !== "waiting" && phase !== "finished") return;
    if (!room?.id) return;
    startPoll(room.id);
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [phase, room?.id, startPoll]);

  // 対局中: Realtime 欠落時のフォールバック（秘密対戦は高頻度、それ以外は低頻度）
  useEffect(() => {
    if (!room?.id) return;
    if (phase !== "playing") return;
    startPoll(room.id, { playingFallback: !isOnlineSecretGame(gameSlug) });
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [phase, room?.id, gameSlug, startPoll]);

  // 相手の接続切れ（Presence から一定時間消えた）を TurnBanner の notice に出す
  const rosterSeatsKey = room?.players.map((p) => p.seatIndex).join(",") ?? "";
  // 別の部屋の Presence は使わない
  const presentSeats =
    presence && presence.roomId === room?.id ? presence.seats : null;
  useEffect(() => {
    if (phase !== "playing" || presentSeats == null || mySeat < 0) {
      setOnlineConnectionNotice(null);
      return;
    }
    const rosterSeats = rosterSeatsKey
      ? rosterSeatsKey.split(",").map((s) => Number(s))
      : [];
    if (disconnectedSeats(rosterSeats, presentSeats, mySeat).length === 0) {
      setOnlineConnectionNotice(null);
      return;
    }
    const timer = setTimeout(
      () => setOnlineConnectionNotice(CONNECTION_LOST_NOTICE),
      CONNECTION_LOST_GRACE_MS
    );
    return () => clearTimeout(timer);
  }, [phase, presentSeats, mySeat, rosterSeatsKey]);

  useEffect(() => () => setOnlineConnectionNotice(null), []);

  // タブ復帰・回線復帰で即座に取り直す（スリープ中に Realtime を取りこぼしても追いつく）
  useEffect(() => {
    const roomId = room?.id;
    if (!roomId) return;
    const onWake = () => {
      if (document.visibilityState !== "visible") return;
      void refreshRoom(roomId).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onWake);
    return () => {
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [room?.id, refreshRoom]);

  return { clearRealtime, subscribeRealtime, broadcastGameState, broadcastGameOptions };
}

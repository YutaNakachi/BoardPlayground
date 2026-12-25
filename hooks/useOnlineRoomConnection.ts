"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { usePlayPage } from "@/components/play/PlayPageContext";
import type { GameState } from "@/lib/online/moves";
import { pollIntervalMs, refreshUntilVersion } from "@/lib/online/poll-interval";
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
  /** Realtime の購読が成立している間だけ true */
  const [realtimeReady, setRealtimeReady] = useState(false);
  const [hidden, setHidden] = useState(false);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
      clearTimeout(pollRef.current);
      pollRef.current = null;
    }
    setRealtimeReady(false);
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

  const subscribeRealtime = useCallback(
    (roomId: string) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;

      // room_state only: it is the sole table in supabase_realtime publication.
      // Broadcast（誰でも送れる）は API を取り直す合図だけに使う。
      // postgres_changes は DB 由来なので形を検証して適用する。
      // DB 由来の通知で知った最新の版。取り直してもまだ届かないときのやり直しに使う
      let announcedVersion = 0;
      const hintRefresh = createCoalescedRunner(() =>
        refreshUntilVersion({
          refresh: () => refreshRoom(roomId),
          reached: () => roomRef.current?.id !== roomId || versionRef.current >= announcedVersion,
        })
      );
      let seenSeats = "";
      let seenPhase = "";
      const applyRow = (raw: unknown) => {
        if (roomRef.current?.id !== roomId) return;
        const row = parseRoomStateRow(raw);
        if (
          !row ||
          (roomRef.current && isOnlineSecretGame(roomRef.current.gameSlug))
        ) {
          announcedVersion = row?.version ?? 0;
          hintRefresh();
          return;
        }
        applyRemoteGameState(row.state, row.version, row.currentPlayer);
        // 開始・終局では、盤面以外（対局の識別子・再戦の準備など）も変わるので部屋ごと取り直す
        if (row.state.phase !== seenPhase) {
          seenPhase = row.state.phase;
          hintRefresh();
        }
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
          const seats = seatsFromPresenceState(channel.presenceState());
          setPresence({ roomId, seats });
          // 参加・退出で名簿が変わった可能性があるので取り直す
          if (seats.join() !== seenSeats) {
            seenSeats = seats.join();
            hintRefresh();
          }
        });

      channelRef.current = channel;
      channel.subscribe((status) => {
        if (channelRef.current !== channel) return;
        setRealtimeReady(status === "SUBSCRIBED");
        if (status !== "SUBSCRIBED") return;
        // 購読が成立するまでの間に進んだ分を取り直す
        hintRefresh();
        if (mySeatRef.current >= 0) {
          void channel.track({ seat: mySeatRef.current });
          broadcastGameOptions();
        }
      });

      realtimeCleanupRef.current = () => {
        channelRef.current = null;
        void supabase.removeChannel(channel);
      };
    },
    [applyRemoteGameState, broadcastGameOptions, mySeatRef, refreshRoom, roomRef, versionRef]
  );

  useEffect(() => {
    return registerPlayExit(clearRealtime);
  }, [registerPlayExit, clearRealtime]);

  useEffect(() => {
    return clearRealtime;
  }, [clearRealtime]);

  // Realtime の取りこぼしに備えた定期確認。間隔は poll-interval.ts
  const roomId = room?.id;
  useEffect(() => {
    if (!roomId || phase === "idle") return;
    const since = Date.now();
    const schedule = () => {
      const delay = pollIntervalMs({ phase, realtimeReady, hidden, idleMs: Date.now() - since });
      pollRef.current = setTimeout(() => {
        void refreshRoom(roomId).catch(() => undefined);
        schedule();
      }, delay);
    };
    schedule();
    return () => {
      if (pollRef.current) {
        clearTimeout(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [phase, roomId, realtimeReady, hidden, refreshRoom]);

  /** 自分の接続が生きていて、相手だけがいない */
  const opponentAway =
    phase === "playing" && realtimeReady && presence?.roomId === roomId && mySeat >= 0 &&
    disconnectedSeats(room?.players.map((p) => p.seatIndex) ?? [], presence?.seats ?? [], mySeat).length > 0;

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
    if (!roomId) return;
    const onWake = () => {
      setHidden(document.visibilityState !== "visible");
      if (document.visibilityState !== "visible") return;
      void refreshRoom(roomId).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onWake);
    return () => {
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [roomId, refreshRoom]);

  return { opponentAway, clearRealtime, subscribeRealtime, broadcastGameState, broadcastGameOptions };
}

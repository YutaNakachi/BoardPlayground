"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { roomEvent } from "@/lib/ga4";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { pollIntervalMs, refreshUntilVersion } from "@/lib/online/poll-interval";
import { createCoalescedRunner } from "@/lib/online/refresh-coalescer";
import { parseRoomStateRow, realtimeHintNeedsRefetch } from "@/lib/online/sync-game-state";
import type { RoomInfo, RoomStatus } from "@/lib/online/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  SELF_OFFLINE_NOTICE,
  CONNECTION_LOST_GRACE_MS,
  CONNECTION_LOST_NOTICE,
  awaySeatKey,
  seatsFromPresenceState,
  setOnlineConnectionNotice,
} from "@/lib/online/connection-notice";

function subscribeNetwork(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

type Params = {
  phase: "idle" | RoomStatus;
  room: RoomInfo | null;
  mySeat: number;
  roomRef: RefObject<RoomInfo | null>;
  mySeatRef: RefObject<number>;
  versionRef: RefObject<number>;
  pendingMoveRef: RefObject<boolean>;
  refreshRoom: (roomId: string) => Promise<unknown>;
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
}: Params) {
  const { registerPlayExit } = usePlayPage();
  /** Realtime Presence で接続中の席（null = まだ分からない / Realtime なし） */
  const [presence, setPresence] = useState<{
    roomId: string;
    seats: number[];
  } | null>(null);
  /** Realtime の購読が成立している間だけ true */
  const [realtimeReady, setRealtimeReady] = useState(false);
  const online = useSyncExternalStore(subscribeNetwork, () => navigator.onLine, () => false);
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
    setPresence(null);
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
      // postgres_changes だけでは対局の識別子が分からないため、API で部屋と局面を取り直す。
      // DB 由来の通知で知った最新の版。取り直してもまだ届かないときのやり直しに使う
      let announcedVersion = 0;
      const hintRefresh = createCoalescedRunner(async () => {
        const round = roomRef.current?.roundId;
        await refreshUntilVersion({
          refresh: () => refreshRoom(roomId),
          reached: () => roomRef.current?.id !== roomId ||
            roomRef.current.roundId !== round || versionRef.current >= announcedVersion,
        });
        if (roomRef.current?.roundId !== round) announcedVersion = 0;
      });
      let seenSeats = "";
      const refreshForRow = (raw: unknown) => {
        if (roomRef.current?.id !== roomId) return;
        announcedVersion = Math.max(announcedVersion, parseRoomStateRow(raw)?.version ?? 0);
        hintRefresh();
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
            refreshForRow(payload.new);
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
            refreshForRow(payload.new);
          }
        )
        // Presence: 相手の接続切れを TurnBanner に出す（表示用のヒント。認証には使わない）
        .on("presence", { event: "sync" }, () => {
          if (channelRef.current !== channel) return;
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
        if (status !== "SUBSCRIBED") {
          setPresence(null);
          return;
        }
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
    [broadcastGameOptions, mySeatRef, refreshRoom, roomRef, versionRef]
  );

  useEffect(() => {
    return registerPlayExit(clearRealtime);
  }, [registerPlayExit, clearRealtime]);

  useEffect(() => {
    return clearRealtime;
  }, [clearRealtime]);

  // Realtime の取りこぼしに備えた定期確認。間隔は poll-interval.ts
  const roomId = room?.id;
  const slug = room?.gameSlug;
  // 一時的な購読の張り直しは数えず、本人のブラウザの回線変化だけを記録する。
  useEffect(() => {
    if (!roomId || !slug || mySeat < 0) return;
    let disconnected = false;
    const lost = () => {
      if (!disconnected) roomEvent("room_disconnect", slug);
      disconnected = true;
    };
    const restored = () => {
      if (disconnected) roomEvent("room_reconnect", slug);
      disconnected = false;
    };
    window.addEventListener("offline", lost);
    window.addEventListener("online", restored);
    return () => {
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", restored);
    };
  }, [roomId, slug, mySeat]);
  useEffect(() => {
    if (!roomId && !roomRef.current) clearRealtime();
  }, [roomId, roomRef, clearRealtime]);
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

  const serverAway = phase === "playing" && online && mySeat >= 0
    ? room?.players.filter(p => p.seatIndex !== mySeat && (p.presence === "away" || p.presence === "absent"))
        .map(p => p.seatIndex).join()
    : "";
  const opponentAway = serverAway || awaySeatKey(
    room?.players.map((p) => p.seatIndex) ?? [],
    presence?.roomId === roomId ? presence?.seats : undefined,
    mySeat,
    phase === "playing" && realtimeReady && online
  );

  useEffect(() => {
    setOnlineConnectionNotice(!online && phase === "playing" ? SELF_OFFLINE_NOTICE : null);
    if (!opponentAway) return;
    const timer = setTimeout(
      () => setOnlineConnectionNotice(CONNECTION_LOST_NOTICE),
      CONNECTION_LOST_GRACE_MS
    );
    return () => clearTimeout(timer);
  }, [opponentAway, online, phase]);

  useEffect(() => () => setOnlineConnectionNotice(null), []);

  // タブ復帰・回線復帰で即座に取り直す（スリープ中に Realtime を取りこぼしても追いつく）
  useEffect(() => {
    if (!roomId) return;
    const onWake = () => {
      setHidden(document.visibilityState !== "visible");
      if (!navigator.onLine || document.visibilityState !== "visible") return;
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

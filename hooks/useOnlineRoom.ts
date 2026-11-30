"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { gameOptionsAfterRefresh } from "@/lib/online/first-player-sync";
import { acceptPolledSnapshot, mergePolledRoom } from "@/lib/online/room-poll";
import {
  pendingJoinMatchesUrlCode,
  readPendingJoin,
  readLastDisplayName,
  saveLastDisplayName,
  savePendingJoin,
} from "@/lib/online/join-room-pending";
import { mergeGameOptions } from "@/lib/online/game-options";
import {
  MOVE_CONFLICT_NOTICE,
  acceptMoveWhileSending,
  noticeAfterAuthoritativeSync,
  versionAfterConflict,
} from "@/lib/online/move-sync";
import { followUpAfterJoin, shouldResumeFromRoomUrl } from "@/lib/online/rejoin-room";
import { isOnlineRematchLoading } from "@/lib/online/result-replay";
import {
  applyMove,
  dejarikTurnSeat,
  turnSeatForState,
  type DejarikOnlineState,
  type GameState,
  type MovePayload,
} from "@/lib/online/moves";

/** サーバー側乱数の手（楽観更新すると結果が一瞬ずれる） */
function isServerRandomMove(move: MovePayload): boolean {
  return move.type === "nebula-spin" || move.type === "ludo-roll";
}
import { getOrCreatePlayerId } from "@/lib/online/player-id";
import { normalizeRoomCodeInput } from "@/lib/online/room-code";
import {
  createRoom,
  fetchRoom,
  joinRoom,
  RoomMoveError,
  sendRoomMove,
  setRoomRematchReady,
  startRoomGame,
  updateRoomGameOptions,
  type StartRoomParams,
} from "@/lib/online/room-client";
import { rematchReadiness } from "@/lib/online/rematch-ready";
import {
  parseRoomStateRow,
  realtimeHintNeedsRefetch,
  shouldApplyRemoteGameVersion,
} from "@/lib/online/sync-game-state";
import { createCoalescedRunner } from "@/lib/online/refresh-coalescer";
import {
  CONNECTION_LOST_GRACE_MS,
  CONNECTION_LOST_NOTICE,
  disconnectedSeats,
  seatsFromPresenceState,
  setOnlineConnectionNotice,
} from "@/lib/online/connection-notice";
import { isOnlineSecretGame } from "@/lib/online/secret-games";
import {
  isOnlineGame,
  type OnlineGameSlug,
  type RoomGameState,
  type RoomInfo,
  type RoomPlayer,
} from "@/lib/online/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

type OnlinePhase = "idle" | "waiting" | "playing" | "finished";

const EMPTY_PLAYERS: RoomPlayer[] = [];

export function useOnlineRoom(gameSlug: string) {
  const { registerPlayExit } = usePlayPage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pendingUrlJoinRef = useRef<string | null>(null);
  const [phase, setPhase] = useState<OnlinePhase>("idle");
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [version, setVersion] = useState(0);
  const [currentPlayer, setCurrentPlayer] = useState<number | null>(null);
  const [myPlayerId, setMyPlayerId] = useState("");
  const [mySeat, setMySeat] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [readyUpdating, setReadyUpdating] = useState(false);
  const readyInFlight = useRef(false);
  const [movePending, setMovePending] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [roomSyncReady, setRoomSyncReady] = useState(true);
  /** Realtime Presence で接続中の席（null = まだ分からない / Realtime なし） */
  const [presence, setPresence] = useState<{
    roomId: string;
    seats: number[];
  } | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const realtimeCleanupRef = useRef<(() => void) | undefined>(undefined);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const versionRef = useRef(0);
  const gameStateRef = useRef<GameState | null>(null);
  const pendingMoveRef = useRef(false);
  const roomRef = useRef(room);
  const myPlayerIdRef = useRef("");
  /** 操作用トークン（x-player-token）。state にせず、送信時だけ読む */
  const playerTokenRef = useRef<string | null>(null);
  const mySeatRef = useRef(-1);
  const optionsRevRef = useRef(0);
  const roomFetchSeqRef = useRef(0);
  const appliedRoomFetchSeqRef = useRef(0);
  const conflictAtVersionRef = useRef<number | null>(null);
  const [autoJoinFailureCode, setAutoJoinFailureCode] = useState<string | null>(
    null
  );

  type MoveRollback = {
    state: GameState;
    version: number;
    currentPlayer: number | null;
    phase: OnlinePhase;
  };

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    myPlayerIdRef.current = myPlayerId;
  }, [myPlayerId]);

  useEffect(() => {
    mySeatRef.current = mySeat;
  }, [mySeat]);

  const clearConflictNotice = useCallback((appliedVersion: number) => {
    setMoveError((prev) =>
      noticeAfterAuthoritativeSync(
        prev,
        appliedVersion,
        conflictAtVersionRef.current
      )
    );
    setError((prev) =>
      noticeAfterAuthoritativeSync(
        prev,
        appliedVersion,
        conflictAtVersionRef.current
      )
    );
    const marker = conflictAtVersionRef.current;
    if (marker != null && appliedVersion >= marker) {
      conflictAtVersionRef.current = null;
    }
  }, []);

  /**
   * 相手へ「状態が進んだ」合図だけを送る。
   * ブロードキャストは偽装できるため、受け手は中身を使わず API から取り直す。
   */
  const broadcastGameState = useCallback(
    (_state: GameState, remoteVersion: number, _remoteCurrentPlayer: number | null) => {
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
  }, []);

  const applyRemoteGameState = useCallback(
    (
      state: GameState,
      remoteVersion: number,
      remoteCurrentPlayer: number | null,
      options?: { fromRefresh?: boolean }
    ): boolean => {
      const remoteGameOver = state.phase === "game-over";
      const secretSlug = roomRef.current?.gameSlug;
      const nonSecret =
        !!secretSlug && !isOnlineSecretGame(secretSlug as OnlineGameSlug);
      if (pendingMoveRef.current) {
        const secretInFlight =
          !!secretSlug &&
          isOnlineSecretGame(secretSlug) &&
          remoteVersion > versionRef.current;
        if (remoteVersion > versionRef.current && !remoteGameOver) {
          pendingMoveRef.current = false;
          setMovePending(false);
        } else if (
          nonSecret &&
          options?.fromRefresh &&
          remoteVersion >= versionRef.current &&
          !remoteGameOver
        ) {
          pendingMoveRef.current = false;
          setMovePending(false);
        } else if (!remoteGameOver && !secretInFlight) {
          return false;
        }
        if (remoteGameOver) {
          pendingMoveRef.current = false;
          setMovePending(false);
        }
      }
      const forceFromServer =
        options?.fromRefresh && remoteVersion > versionRef.current;
      if (
        !forceFromServer &&
        !shouldApplyRemoteGameVersion(
          remoteVersion,
          versionRef.current,
          state,
          gameStateRef.current
        )
      ) {
        return false;
      }
      setGameState(state);
      gameStateRef.current = state;
      setVersion(remoteVersion);
      versionRef.current = remoteVersion;
      clearConflictNotice(remoteVersion);
      let resolvedCurrentPlayer = remoteCurrentPlayer;
      if (roomRef.current?.gameSlug === "dejarik") {
        const seat = dejarikTurnSeat(state as DejarikOnlineState);
        if (seat !== null) resolvedCurrentPlayer = seat;
      }
      setCurrentPlayer(resolvedCurrentPlayer);
      if (
        state.phase === "playing" ||
        state.phase === "placement" ||
        state.phase === "selecting"
      ) {
        setPhase("playing");
      } else if (state.phase === "game-over") {
        setPhase("finished");
        setRoom((prev) =>
          prev && prev.status !== "finished"
            ? { ...prev, status: "finished" }
            : prev
        );
      }
      return true;
    },
    [clearConflictNotice]
  );

  const refreshRoom = useCallback(
    async (roomId: string) => {
    const revAtStart = optionsRevRef.current;
    const seq = ++roomFetchSeqRef.current;
    let data: Awaited<ReturnType<typeof fetchRoom>>;
    try {
      // トークンで自分の席が分かる（手札秘匿ゲームは自分の手札も返る）
      data = await fetchRoom(roomId, playerTokenRef.current);
    } catch {
      return null;
    }
    // 次の取得がすでに飛んでいても、この完了が未適用なら席一覧へ反映する。
    if (!acceptPolledSnapshot(seq, appliedRoomFetchSeqRef.current)) {
      return null;
    }
    appliedRoomFetchSeqRef.current = seq;
    if (data.room.mySeat != null && data.room.mySeat !== mySeatRef.current) {
      mySeatRef.current = data.room.mySeat;
      setMySeat(data.room.mySeat);
    }
    setRoom((prev) => {
      const keepOptions =
        prev != null &&
        gameOptionsAfterRefresh({
          previous: prev.gameOptions,
          incoming: data.room.gameOptions,
          revisionAtFetchStart: revAtStart,
          currentRevision: optionsRevRef.current,
        }) === prev.gameOptions &&
        prev.gameOptions !== data.room.gameOptions;
      return mergePolledRoom(prev, data.room, keepOptions);
    });
    if (data.gameState) {
      const remoteState = data.gameState.state as GameState;
      const applied = applyRemoteGameState(
        remoteState,
        data.gameState.version,
        data.gameState.currentPlayer,
        { fromRefresh: true }
      );
      if (applied) {
        if (remoteState.phase === "game-over" || data.room.status === "finished") {
          setPhase("finished");
        } else if (data.room.status === "playing") {
          setPhase("playing");
        }
      }
    } else if (data.room.status === "waiting") {
      setPhase("waiting");
    }
    setRoomSyncReady(true);
    return data;
  },
    [applyRemoteGameState]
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

      return () => {
        channelRef.current = null;
        void supabase.removeChannel(channel);
      };
    },
    [applyRemoteGameState, refreshRoom, startPoll]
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
  const rosterSeatsKey = (room?.players ?? EMPTY_PLAYERS)
    .map((p) => p.seatIndex)
    .join(",");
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

  const syncRoomUrl = useCallback(
    (code: string) => {
      const next = `/play/${gameSlug}?room=${encodeURIComponent(code)}`;
      if (typeof window === "undefined") return;
      const here = `${window.location.pathname}${window.location.search}`;
      if (here === next) return;
      router.replace(next, { scroll: false });
    },
    [gameSlug, router]
  );

  const setupRoom = useCallback(
    (
      roomId: string,
      playerId: string,
      playerToken: string,
      seatIndex: number,
      roomInfo: RoomInfo,
      initialGameState?: RoomGameState | null
    ) => {
      clearRealtime();
      myPlayerIdRef.current = playerId;
      playerTokenRef.current = playerToken;
      setMyPlayerId(playerId);
      mySeatRef.current = seatIndex;
      setMySeat(seatIndex);
      setRoom(roomInfo);
      roomRef.current = roomInfo;
      setMoveError(null);
      conflictAtVersionRef.current = null;
      setAutoJoinFailureCode(null);
      const me = roomInfo.players.find((p) => p.seatIndex === seatIndex);
      savePendingJoin(roomInfo.code, me?.displayName ?? "プレイヤー", {
        roomId,
        playerId,
        seatIndex,
      });
      if (me?.displayName) {
        saveLastDisplayName(me.displayName);
      }
      setVersion(0);
      versionRef.current = 0;
      gameStateRef.current = null;
      setPhase(
        roomInfo.status === "waiting"
          ? "waiting"
          : roomInfo.status === "finished"
            ? "finished"
            : "playing"
      );
      if (initialGameState) {
        applyRemoteGameState(
          initialGameState.state as GameState,
          initialGameState.version,
          initialGameState.currentPlayer,
          { fromRefresh: true }
        );
        setRoomSyncReady(true);
      } else {
        setGameState(null);
        gameStateRef.current = null;
        setCurrentPlayer(null);
        setRoomSyncReady(false);
      }
      const cleanup = subscribeRealtime(roomId);
      if (cleanup) {
        realtimeCleanupRef.current = cleanup;
      }
      syncRoomUrl(roomInfo.code);
      void refreshRoom(roomId);
      return cleanup;
    },
    [applyRemoteGameState, clearRealtime, refreshRoom, subscribeRealtime, syncRoomUrl]
  );

  const reset = useCallback(() => {
    clearRealtime();
    setPhase("idle");
    setRoom(null);
    setGameState(null);
    gameStateRef.current = null;
    setVersion(0);
    versionRef.current = 0;
    setCurrentPlayer(null);
    setMyPlayerId("");
    myPlayerIdRef.current = "";
    playerTokenRef.current = null;
    mySeatRef.current = -1;
    setMySeat(-1);
    setError(null);
    conflictAtVersionRef.current = null;
    pendingUrlJoinRef.current = null;
    setAutoJoinFailureCode(null);
  }, [clearRealtime]);

  const completeJoinWithCode = useCallback(
    async (code: string, displayName: string) => {
      const normalizedCode = normalizeRoomCodeInput(code);
      pendingUrlJoinRef.current = normalizedCode || code;
      setAutoJoinFailureCode(null);
      setLoading(true);
      setError(null);
      try {
        const trimmedName = displayName.trim();
        if (!trimmedName) {
          throw new Error("プレイヤー名を入力してください");
        }
        const result = await joinRoom(code, trimmedName);
        if (!result.gameSlug || !isOnlineGame(result.gameSlug)) {
          throw new Error("この部屋のゲームに参加できません");
        }
        const follow = followUpAfterJoin({
          pageSlug: gameSlug,
          joinedSlug: result.gameSlug,
          seatIndex: result.seatIndex,
          status: result.status,
        });
        if (follow === "stay-on-form") {
          throw new Error("この部屋のゲームに参加できません");
        }
        savePendingJoin(result.code, trimmedName, {
          roomId: result.roomId,
          playerId: result.playerId,
          seatIndex: result.seatIndex,
        });
        saveLastDisplayName(trimmedName);
        if (follow === "redirect") {
          reset();
          router.replace(
            `/play/${result.gameSlug}?room=${encodeURIComponent(result.code)}`
          );
          return;
        }
        const data = await fetchRoom(result.roomId, result.playerToken);
        setupRoom(
          result.roomId,
          result.playerId,
          result.playerToken,
          result.seatIndex,
          data.room,
          data.gameState
        );
      } catch (e) {
        setAutoJoinFailureCode(normalizedCode || code);
        setError(e instanceof Error ? e.message : "部屋への参加に失敗しました");
      } finally {
        setLoading(false);
        pendingUrlJoinRef.current = null;
      }
    },
    [gameSlug, setupRoom, reset, router]
  );

  const joinCodeFromUrl = useMemo(() => {
    const raw = searchParams.get("room");
    if (!raw) return null;
    const normalized = normalizeRoomCodeInput(raw);
    return normalized.length >= 6 ? normalized : null;
  }, [searchParams]);

  const autoJoinGaveUp =
    autoJoinFailureCode != null && autoJoinFailureCode === joinCodeFromUrl;

  const completingPendingJoin = useMemo(() => {
    if (autoJoinGaveUp || error) return false;
    const pending = pendingJoinMatchesUrlCode(joinCodeFromUrl);
    return shouldResumeFromRoomUrl({
      roomCode: joinCodeFromUrl,
      phase,
      hasRoom: room != null,
      displayName: pending?.displayName ?? readLastDisplayName(),
    });
  }, [autoJoinGaveUp, error, room, phase, joinCodeFromUrl]);

  useEffect(() => {
    if (autoJoinGaveUp || error) return;
    if (pendingUrlJoinRef.current === joinCodeFromUrl) return;
    const pending = pendingJoinMatchesUrlCode(joinCodeFromUrl);
    const displayName = pending?.displayName ?? readLastDisplayName() ?? null;
    if (
      !shouldResumeFromRoomUrl({
        roomCode: joinCodeFromUrl,
        phase,
        hasRoom: room != null,
        displayName,
      }) ||
      !joinCodeFromUrl ||
      !displayName
    ) {
      return;
    }

    pendingUrlJoinRef.current = joinCodeFromUrl;
    queueMicrotask(() => {
      void completeJoinWithCode(joinCodeFromUrl, displayName);
    });
  }, [
    autoJoinGaveUp,
    error,
    joinCodeFromUrl,
    phase,
    room,
    completeJoinWithCode,
  ]);

  useEffect(() => {
    if (!room || room.gameSlug === gameSlug) return;
    const existing = readPendingJoin();
    if (!existing) {
      savePendingJoin(room.code, "プレイヤー");
    }
    const target = `/play/${room.gameSlug}?room=${encodeURIComponent(room.code)}`;
    clearRealtime();
    router.replace(target);
  }, [room, gameSlug, clearRealtime, router]);

  const handleCreate = useCallback(
    async (displayName: string, gameOptions?: Record<string, unknown>) => {
      setLoading(true);
      setError(null);
      try {
        const result = await createRoom(gameSlug, displayName, gameOptions);
        const data = await fetchRoom(result.roomId, result.playerToken);
        setupRoom(
          result.roomId,
          result.playerId,
          result.playerToken,
          result.seatIndex,
          data.room,
          data.gameState
        );
        saveLastDisplayName(displayName.trim());
      } catch (e) {
        setError(e instanceof Error ? e.message : "エラーが発生しました");
      } finally {
        setLoading(false);
      }
    },
    [gameSlug, setupRoom]
  );

  const handleJoin = useCallback(
    async (code: string, displayName: string) => {
      await completeJoinWithCode(code, displayName);
    },
    [completeJoinWithCode]
  );

  /** 設定変更の合図だけを送る（受け手は API から取り直す） */
  const broadcastGameOptions = useCallback(
    (_gameOptions: Record<string, unknown>) => {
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

  const optionsChainRef = useRef(Promise.resolve());

  const writeGameOptions = useCallback(
    async (partial: Record<string, unknown>) => {
      const current = roomRef.current;
      const token = playerTokenRef.current;
      if (
        !current ||
        !token ||
        current.hostSeat == null ||
        current.hostSeat !== mySeatRef.current
      ) {
        return false;
      }
      setError(null);
      const slug = current.gameSlug as OnlineGameSlug;
      const merged = mergeGameOptions(slug, current.gameOptions, partial);
      if (merged) {
        optionsRevRef.current += 1;
        const nextOptions = merged as Record<string, unknown>;
        roomRef.current = { ...current, gameOptions: nextOptions };
        setRoom((prev) =>
          prev ? { ...prev, gameOptions: nextOptions } : prev
        );
      }
      try {
        const saved = await updateRoomGameOptions(current.id, token, partial);
        if (roomRef.current?.id !== current.id) return false;
        optionsRevRef.current += 1;
        roomRef.current = {
          ...(roomRef.current ?? current),
          gameOptions: saved,
        };
        setRoom((prev) => (prev ? { ...prev, gameOptions: saved } : prev));
        broadcastGameOptions(saved);
        await refreshRoom(current.id);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "設定の保存に失敗しました");
        optionsRevRef.current += 1;
        try {
          await refreshRoom(current.id);
        } catch {
          // 失敗通知は残し、次のポーリングで部屋情報を取り直す
        }
        return false;
      }
    },
    [broadcastGameOptions, refreshRoom]
  );

  const handleUpdateGameOptions = useCallback(
    (partial: Record<string, unknown>) => {
      const run = optionsChainRef.current
        .catch(() => undefined)
        .then(() => writeGameOptions(partial));
      optionsChainRef.current = run.then(
        () => undefined,
        () => undefined
      );
      return run.then(() => undefined);
    },
    [writeGameOptions]
  );

  const handleStart = useCallback(
    async (params?: StartRoomParams) => {
      const token = playerTokenRef.current;
      if (!room || !token) return;
      setLoading(true);
      setError(null);
      try {
        await startRoomGame(room.id, token, params);
        // 開始の応答より先に手が送られているときは、その待ちを消さない。
        if (!pendingMoveRef.current) {
          setMovePending(false);
        }
        const data = await refreshRoom(room.id);
        if (
          data?.gameState &&
          (data.gameState.state as GameState).phase !== "game-over" &&
          data.room.status === "playing"
        ) {
          setPhase("playing");
        }
        if (
          data?.gameState &&
          !pendingMoveRef.current &&
          data.gameState.version >= versionRef.current
        ) {
          broadcastGameState(
            data.gameState.state as GameState,
            data.gameState.version,
            data.gameState.currentPlayer
          );
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "開始に失敗しました");
      } finally {
        setLoading(false);
      }
    },
    [room, refreshRoom, broadcastGameState]
  );

  const handleRematch = useCallback(
    async (params?: StartRoomParams) => {
      if (!room?.roundId || loading || !rematchReadiness(room).allReady) return;
      const ended =
        phase === "finished" ||
        room.status === "finished" ||
        gameState?.phase === "game-over";
      if (!ended) return;
      pendingMoveRef.current = false;
      setMovePending(false);
      await handleStart({ ...params, roundId: room.roundId });
    },
    [room, phase, gameState, handleStart, loading]
  );

  const handleRematchReady = useCallback(async (ready: boolean) => {
    const token = playerTokenRef.current;
    if (!room?.roundId || !token || readyInFlight.current) return;
    readyInFlight.current = true;
    setReadyUpdating(true);
    setError(null);
    try {
      await setRoomRematchReady(room.id, token, room.roundId, ready);
      if (roomRef.current?.id !== room.id) return;
      broadcastGameOptions(room.gameOptions);
      await refreshRoom(room.id);
    } catch (e) {
      if (roomRef.current?.id === room.id) {
        setError(e instanceof Error ? e.message : "準備状態を保存できませんでした");
      }
    } finally {
      readyInFlight.current = false;
      setReadyUpdating(false);
    }
  }, [room, broadcastGameOptions, refreshRoom]);

  const applyServerMoveSuccess = useCallback(
    (
      serverState: GameState,
      serverVersion: number,
      serverCurrentPlayer: number | null
    ) => {
      versionRef.current = serverVersion;
      setVersion(serverVersion);
      setGameState(serverState);
      gameStateRef.current = serverState;
      clearConflictNotice(serverVersion);
      let resolvedCurrentPlayer = serverCurrentPlayer;
      if (roomRef.current?.gameSlug === "dejarik") {
        const seat = dejarikTurnSeat(serverState as DejarikOnlineState);
        if (seat !== null) resolvedCurrentPlayer = seat;
      }
      setCurrentPlayer(resolvedCurrentPlayer);
      if (serverState.phase === "game-over") {
        setPhase("finished");
        setRoom((prev) =>
          prev && prev.status !== "finished"
            ? { ...prev, status: "finished" }
            : prev
        );
      }
      broadcastGameState(serverState, serverVersion, resolvedCurrentPlayer);
    },
    [broadcastGameState, clearConflictNotice]
  );

  const sendMovePipelineRef = useRef<
    (
      move: MovePayload,
      expectedVersion: number,
      rollback: MoveRollback
    ) => Promise<void>
  >(async () => {});

  useEffect(() => {
    sendMovePipelineRef.current = (
      move: MovePayload,
      expectedVersion: number,
      rollback: MoveRollback
    ) => {
      const token = playerTokenRef.current;
      if (!room || !token) {
        pendingMoveRef.current = false;
        setMovePending(false);
        return Promise.resolve();
      }

      pendingMoveRef.current = true;
      setMovePending(true);
      setMoveError(null);

      return sendRoomMove(room.id, token, move, expectedVersion)
        .then((serverResult) => {
          applyServerMoveSuccess(
            serverResult.state as GameState,
            serverResult.version,
            serverResult.currentPlayer
          );
          pendingMoveRef.current = false;
          setMovePending(false);
        })
        .catch((e) => {
          const secretInFlight = isOnlineSecretGame(room.gameSlug);
          const conflict = e instanceof RoomMoveError && e.status === 409;
          const serverVersion =
            e instanceof RoomMoveError ? e.serverVersion : null;
          const serverSnapshot =
            e instanceof RoomMoveError ? e.gameState : null;

          if (conflict && serverSnapshot?.state) {
            applyServerMoveSuccess(
              serverSnapshot.state as GameState,
              serverSnapshot.version,
              serverSnapshot.currentPlayer
            );
            pendingMoveRef.current = false;
            setMovePending(false);
            return;
          }

          if (conflict) {
            const nextVersion = versionAfterConflict({
              staleExpected: rollback.version,
              currentVersion: versionRef.current,
              serverVersion,
            });
            conflictAtVersionRef.current = nextVersion;
            if (nextVersion > versionRef.current) {
              versionRef.current = nextVersion;
              setVersion(nextVersion);
            }
            const newerLanded = versionRef.current > rollback.version;
            if (!newerLanded) {
              setGameState(rollback.state);
              gameStateRef.current = rollback.state;
              setCurrentPlayer(rollback.currentPlayer);
              setPhase(rollback.phase);
            }
            setMoveError(MOVE_CONFLICT_NOTICE);
            setError(MOVE_CONFLICT_NOTICE);
            pendingMoveRef.current = false;
            setMovePending(false);
            void refreshRoom(room.id);
            return;
          }

          const newerLanded = versionRef.current > rollback.version;
          if (!newerLanded) {
            setGameState(rollback.state);
            gameStateRef.current = rollback.state;
            setVersion(rollback.version);
            versionRef.current = rollback.version;
            setCurrentPlayer(rollback.currentPlayer);
            setPhase(rollback.phase);
            if (secretInFlight) {
              broadcastGameState(
                rollback.state,
                rollback.version,
                rollback.currentPlayer
              );
            }
          }
          const message =
            e instanceof Error ? e.message : "手の送信に失敗しました";
          setMoveError(message);
          setError(message);
          void refreshRoom(room.id);
          pendingMoveRef.current = false;
          setMovePending(false);
          if (secretInFlight) {
            throw e;
          }
        });
    };
  }, [
    room,
    applyServerMoveSuccess,
    refreshRoom,
    broadcastGameState,
  ]);

  const sendMovePipeline = useCallback(
    (move: MovePayload, expectedVersion: number, rollback: MoveRollback) => {
      return sendMovePipelineRef.current(move, expectedVersion, rollback);
    },
    []
  );

  const handleMove = useCallback(
    (move: MovePayload) => {
      if (!room || mySeat < 0) return;
      if (!acceptMoveWhileSending(pendingMoveRef.current)) return;
      const liveState = gameStateRef.current;
      if (!liveState) return;

      const slug = room.gameSlug as OnlineGameSlug;
      if (isOnlineSecretGame(slug)) {
        if (liveState.phase === "game-over") return;
        const view = liveState as import("@/lib/play/king-and-spy/types").KingAndSpyViewState;
        const rollback: MoveRollback = {
          state: liveState,
          version: versionRef.current,
          currentPlayer,
          phase,
        };
        if (move.type === "king-and-spy-hand-ready") {
          if (view.showcase) return;
          if (view.handReady?.[mySeat]) return;
          if (!view.committedReady?.[mySeat]) return;
          return sendMovePipeline(move, rollback.version, rollback);
        }
        if (view.committedReady?.[mySeat]) return;
        if (move.type !== "king-and-spy-commit") return;

        return sendMovePipeline(move, rollback.version, rollback);
      }

      const actorSeat = turnSeatForState(slug, liveState);
      const onTurn =
        currentPlayer === mySeat ||
        (actorSeat !== null && actorSeat === mySeat);
      if (!onTurn) return;

      const result = applyMove(
        slug,
        liveState,
        mySeat,
        move,
        room.gameOptions
      );
      if ("error" in result) return;

      const rollbackSeat = turnSeatForState(slug, liveState);
      const rollbackCurrent =
        rollbackSeat !== null
          ? rollbackSeat
          : currentPlayer !== null
            ? currentPlayer
            : actorSeat;

      if (isServerRandomMove(move)) {
        const rollback: MoveRollback = {
          state: liveState,
          version: versionRef.current,
          currentPlayer: rollbackCurrent,
          phase,
        };
        sendMovePipeline(move, versionRef.current, rollback);
        return;
      }

      const rollback: MoveRollback = {
        state: liveState,
        version: versionRef.current,
        currentPlayer: rollbackCurrent,
        phase: liveState.phase === "game-over" ? "finished" : phase,
      };

      pendingMoveRef.current = true;
      sendMovePipeline(move, versionRef.current, rollback);
    },
    [room, mySeat, currentPlayer, phase, sendMovePipeline]
  );

  const isHost = room?.hostSeat != null && mySeat >= 0 && room.hostSeat === mySeat;
  const isMyTurn = useMemo(() => {
    if (mySeat < 0) return false;
    if (room?.gameSlug && isOnlineSecretGame(room.gameSlug) && gameState) {
      const view = gameState as import("@/lib/play/king-and-spy/types").KingAndSpyViewState;
      if (view.committedReady) {
        return view.phase !== "game-over" && !view.committedReady[mySeat];
      }
    }
    const slug = room?.gameSlug as OnlineGameSlug | undefined;
    if (gameState && slug) {
      const seat = turnSeatForState(slug, gameState);
      if (seat !== null) return seat === mySeat;
    }
    return currentPlayer === mySeat;
  }, [room?.gameSlug, gameState, mySeat, currentPlayer]);
  const resolvedPlayerId = myPlayerId || getOrCreatePlayerId();
  const players = room?.players ?? EMPTY_PLAYERS;
  const maxPlayers = room?.maxPlayers ?? 2;
  const canStart = players.length === maxPlayers;

  const rematchLoading = isOnlineRematchLoading(
    loading,
    phase,
    room?.status,
    gameState?.phase
  );

  return useMemo(
    () => ({
      phase,
      room,
      gameState,
      version,
      currentPlayer,
      myPlayerId: resolvedPlayerId,
      mySeat,
      isHost,
      isMyTurn,
      players,
      maxPlayers,
      canStart,
      error,
      loading,
      rematchLoading,
      readyUpdating,
      movePending,
      moveError,
      roomSyncReady,
      handleCreate,
      handleJoin,
      handleUpdateGameOptions,
      handleStart,
      handleRematch,
      handleRematchReady,
      handleMove,
      reset,
      refreshRoom,
      joinCodeFromUrl,
      completingPendingJoin,
    }),
    [
      phase,
      room,
      gameState,
      version,
      currentPlayer,
      resolvedPlayerId,
      mySeat,
      isHost,
      isMyTurn,
      players,
      maxPlayers,
      canStart,
      error,
      loading,
      rematchLoading,
      readyUpdating,
      movePending,
      moveError,
      roomSyncReady,
      handleCreate,
      handleJoin,
      handleUpdateGameOptions,
      handleStart,
      handleRematch,
      handleRematchReady,
      handleMove,
      reset,
      refreshRoom,
      joinCodeFromUrl,
      completingPendingJoin,
    ]
  );
}

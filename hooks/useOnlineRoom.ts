"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { readRoomTokenByCode, removeRoomToken } from "@/lib/online/room-token-store";
import { gameStart, gameEnd, roomEvent, inviteSuccess } from "@/lib/ga4";
import { useAttentionTitle } from "./useAttentionTitle";
import { useOnlineRoomConnection } from "./useOnlineRoomConnection";
import { attentionTitle, onlineAttention } from "@/lib/online/attention";
import { readForfeit, stateBeforeForfeit, type ForfeitKind } from "@/lib/online/forfeit";
import { setOnlineMatchControl } from "@/lib/online/match-control";
import { gameOptionsAfterRefresh } from "@/lib/online/first-player-sync";
import { roundTransition, acceptPolledSnapshot, mergePolledRoom } from "@/lib/online/room-poll";
import {
  clearPendingJoin,
  prepareRoomHandoff,
  takeRoomHandoff,
  pendingJoinMatchesUrlCode,
  readPendingJoin,
  savePendingJoin,
} from "@/lib/online/join-room-pending";
import { manageSeat } from "@/lib/online/room-presence";
import { hasPendingJoinAttempt } from "@/lib/online/room-attempt";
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
import { hasEnglishGame } from "@/lib/i18n";
import { getOrCreatePlayerId } from "@/lib/online/player-id";
import { normalizeRoomCodeInput } from "@/lib/online/room-code";
import {
  createRoom,
  fetchRoom,
  forfeitRoomMatch,
  findRoomToWatch,
  joinRoom,
  leaveRoom,
  RoomMoveError,
  RoomReadError,
  sendRoomMove,
  setRoomRematchReady,
  startRoomGame,
  updateRoomGameOptions,
  type CreateRoomResponse,
  type StartRoomParams,
} from "@/lib/online/room-client";
import { rematchReadiness } from "@/lib/online/rematch-ready";
import { canWatchGame, roomWatchPath } from "@/lib/online/room-invite";
import {
  shouldApplyRemoteGameVersion,
} from "@/lib/online/sync-game-state";
import { isOnlineSecretGame } from "@/lib/online/secret-games";
import {
  isOnlineGame,
  type OnlineGameSlug,
  type RoomGameState,
  type RoomInfo,
  type RoomPlayer,
} from "@/lib/online/types";

type OnlinePhase = "idle" | "waiting" | "playing" | "finished";

const EMPTY_PLAYERS: RoomPlayer[] = [];

/** クライアントでは常に true。SSR / ハイドレーション中は server snapshot の false を使う。 */
const subscribeStorageReady = () => () => {};
const getStorageReadyClient = () => true;
const getStorageReadyServer = () => false;

function isEnglishRoom(slug: string) {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/en/") && hasEnglishGame(slug);
}

function playPath(slug: string) {
  return `${isEnglishRoom(slug) ? "/en" : ""}/play/${encodeURIComponent(slug)}`;
}

export function useOnlineRoom(gameSlug: string) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const watchCode = searchParams.get("watch");
  const isSpectating = watchCode !== null;
  const pendingUrlJoinRef = useRef<string | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [phase, setPhase] = useState<OnlinePhase>("idle");
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [abandonVersion, setAbandonVersion] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [currentPlayer, setCurrentPlayer] = useState<number | null>(null);
  const [myPlayerId, setMyPlayerId] = useState("");
  const [mySeat, setMySeat] = useState(-1);
  const lastPhase = useRef<OnlinePhase>("idle");
  useEffect(() => {
    if (mySeat >= 0 && !isSpectating && lastPhase.current !== phase) {
      if (phase === "playing") gameStart(gameSlug, "online");
      if (phase === "finished") gameEnd(gameSlug);
    }
    lastPhase.current = phase;
  }, [gameSlug, phase, mySeat, isSpectating]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [readyUpdating, setReadyUpdating] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leaveInFlight = useRef(false);
  const readyInFlight = useRef(false);
  const [movePending, setMovePending] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [roomSyncReady, setRoomSyncReady] = useState(true);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const recovery = useRef<CreateRoomResponse | null>(null);
  const retiredRounds = useRef(new Set<string>());
  const [endMatchError, setEndMatchError] = useState<string | null>(null);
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

  const applyRemoteGameState = useCallback(
    (
      state: GameState,
      remoteVersion: number,
      remoteCurrentPlayer: number | null,
      options?: { fromRefresh?: boolean }
    ): boolean => {
      const remoteGameOver = state.phase === "game-over";
      const secretSlug = roomRef.current?.gameSlug;
      if (pendingMoveRef.current) {
        const secretInFlight =
          !!secretSlug &&
          isOnlineSecretGame(secretSlug) &&
          remoteVersion > versionRef.current;
        if (remoteVersion > versionRef.current && !remoteGameOver) {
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

  const clearSession = useCallback(() => {
    roomRef.current = null;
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
    appliedRoomFetchSeqRef.current = roomFetchSeqRef.current;
    retiredRounds.current.clear();
    pendingMoveRef.current = false;
    setMovePending(false);
    setMoveError(null);
    setEndMatchError(null);
    recovery.current = null;
    setRecoveryCode(null);
  }, []);

  const endSession = useCallback((id: string, code: string, token: string | null, message: string) => {
    if (token) {
      removeRoomToken(id, token);
      if (pendingJoinMatchesUrlCode(code)) clearPendingJoin();
    }
    clearSession();
    setAutoJoinFailureCode(code);
    setError(message);
    router.replace(playPath(gameSlug), { scroll: false });
  }, [clearSession, gameSlug, router]);

  const refreshRoom = useCallback(
    async (roomId: string) => {
    if (!mounted.current) return null;
    const playerToken = playerTokenRef.current;
    const revAtStart = optionsRevRef.current;
    const seq = ++roomFetchSeqRef.current;
    let data: Awaited<ReturnType<typeof fetchRoom>>;
    try {
      // トークンで自分の席が分かる（手札秘匿ゲームは自分の手札も返る）
      data = await fetchRoom(roomId, playerToken);
    } catch (e) {
      if (
        mounted.current && roomRef.current?.id === roomId && playerTokenRef.current === playerToken &&
        acceptPolledSnapshot(seq, appliedRoomFetchSeqRef.current) && e instanceof RoomReadError &&
        (e.status === 404 || e.status === 410)
      ) {
        endSession(roomId, roomRef.current.code, playerToken, e.message);
      }
      return null;
    }
    if (
      !mounted.current || data.room.id !== roomId ||
      roomRef.current?.id !== roomId ||
      playerTokenRef.current !== playerToken
    ) {
      return null;
    }
    const current = roomRef.current;
    const transition = roundTransition(current.roundId, data.room.roundId, retiredRounds.current);
    if (transition === "stale") return null;
    // 同じ局の古い待機応答は捨てる。終局を見逃した後の別の局への移行は許可する。
    if (
      transition === "same" && !data.gameState && data.room.status === "waiting" &&
      gameStateRef.current !== null && gameStateRef.current.phase !== "game-over"
    ) {
      return null;
    }
    // 次の取得がすでに飛んでいても、この完了が未適用なら席一覧へ反映する。
    if (!acceptPolledSnapshot(seq, appliedRoomFetchSeqRef.current)) {
      return null;
    }
    appliedRoomFetchSeqRef.current = seq;
    if (playerToken && data.room.mySeat == null) {
      endSession(roomId, current.code, playerToken, "この部屋の席がなくなりました。参加し直してください。");
      return null;
    }
    if (transition === "changed") {
      if (current.roundId) retiredRounds.current.add(current.roundId);
      versionRef.current = 0;
      gameStateRef.current = null;
      pendingMoveRef.current = false;
      conflictAtVersionRef.current = null;
      setMovePending(false);
      setMoveError(null);
      setEndMatchError(null);
      setError(null);
    }
    const nextSeat = data.room.mySeat ?? -1;
    if (nextSeat !== mySeatRef.current) {
      mySeatRef.current = nextSeat;
      setMySeat(nextSeat);
    }
    const keepOptions =
      transition === "same" && current.maxPlayers === data.room.maxPlayers &&
      gameOptionsAfterRefresh({
        previous: current.gameOptions,
        incoming: data.room.gameOptions,
        revisionAtFetchStart: revAtStart,
        currentRevision: optionsRevRef.current,
      }) === current.gameOptions &&
      current.gameOptions !== data.room.gameOptions;
    const merged = mergePolledRoom(current, data.room, keepOptions);
    roomRef.current = merged;
    setRoom(merged);
    setAbandonVersion(data.gameState?.canAbandon ? data.gameState.version : null);
    if (data.gameState) {
      const remoteState = data.gameState.state as GameState;
      const applied = applyRemoteGameState(
        remoteState,
        data.gameState.version,
        data.gameState.currentPlayer,
        { fromRefresh: true }
      );
      if (applied) {
        // 部屋の情報を読んだ直後に終局することがあるので、盤面から判定する。
        setPhase(remoteState.phase === "game-over" ? "finished" : "playing");
      }
    } else if (data.room.status === "waiting") {
      setPhase("waiting");
      setGameState(null);
      gameStateRef.current = null;
      setVersion(0);
      versionRef.current = 0;
      setCurrentPlayer(null);
    }
    setRoomSyncReady(true);
    return data;
  },
    [applyRemoteGameState, endSession]
  );

  const { opponentAway, clearRealtime, subscribeRealtime, broadcastGameState, broadcastGameOptions } =
    useOnlineRoomConnection({
      phase,
      room,
      mySeat,
      roomRef,
      mySeatRef,
      versionRef,
      pendingMoveRef,
      refreshRoom,
    });

  const syncRoomUrl = useCallback(
    (code: string) => {
      const next = `${playPath(gameSlug)}?room=${encodeURIComponent(code)}`;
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
      playerToken: string | null,
      seatIndex: number,
      roomInfo: RoomInfo,
      initialGameState?: RoomGameState | null
    ) => {
      clearRealtime();
      retiredRounds.current.clear();
      appliedRoomFetchSeqRef.current = roomFetchSeqRef.current;
      recovery.current = null;
      setRecoveryCode(null);
      myPlayerIdRef.current = playerId;
      playerTokenRef.current = playerToken;
      setMyPlayerId(playerId);
      mySeatRef.current = seatIndex;
      setMySeat(seatIndex);
      setRoom(roomInfo);
      setAbandonVersion(initialGameState?.canAbandon ? initialGameState.version : null);
      roomRef.current = roomInfo;
      setMoveError(null);
      conflictAtVersionRef.current = null;
      setAutoJoinFailureCode(null);
      if (playerToken) {
        const me = roomInfo.players.find((p) => p.seatIndex === seatIndex);
        savePendingJoin(roomInfo.code, me?.displayName ?? (isEnglishRoom(roomInfo.gameSlug) ? "Player" : "プレイヤー"), {
          roomId,
          playerId,
          seatIndex,
        });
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
      subscribeRealtime(roomId);
      if (playerToken) syncRoomUrl(roomInfo.code);
      void refreshRoom(roomId);
    },
    [applyRemoteGameState, clearRealtime, refreshRoom, subscribeRealtime, syncRoomUrl]
  );

  useEffect(() => {
    if (watchCode === null) return;
    const controller = new AbortController();
    const watch = async () => {
      try {
        const code = normalizeRoomCodeInput(watchCode);
        const match = await findRoomToWatch(code, controller.signal);
        if (controller.signal.aborted) return;
        if (match.gameSlug !== gameSlug) {
          const prefix = isEnglishRoom(match.gameSlug) ? "/en" : "";
          router.replace(prefix + roomWatchPath(match.gameSlug, code));
          return;
        }
        const data = await fetchRoom(match.roomId);
        if (controller.signal.aborted) return;
        if (data.room.gameSlug !== gameSlug || !canWatchGame(data.room.gameSlug)) {
          throw new Error("観戦できる部屋が見つかりません");
        }
        setError(null);
        setupRoom(match.roomId, "", null, -1, data.room, data.gameState);
        inviteSuccess("watch", gameSlug);
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : "観戦する部屋を開けませんでした");
        }
      }
    };
    void watch();
    return () => controller.abort();
  }, [watchCode, gameSlug, router, setupRoom]);

  const reset = useCallback(() => {
    clearRealtime();
    const code = roomRef.current?.code ?? recovery.current?.code;
    clearSession();
    if (code) setAutoJoinFailureCode(code);
    if (isSpectating || code) router.replace(playPath(gameSlug), { scroll: false });
  }, [clearRealtime, clearSession, gameSlug, isSpectating, router]);

  // POST は確定済み。初回の読み込みが失敗しても部屋作成・参加は繰り返さない。
  const connectSeat = useCallback(async (seat: CreateRoomResponse) => {
    if (!mounted.current) return;
    recovery.current = seat;
    const { roomId, code, playerId, playerToken, seatIndex } = seat;
    try {
      const data = await fetchRoom(roomId, playerToken);
      if (!mounted.current || recovery.current !== seat) return;
      if (data.room.mySeat !== seatIndex) {
        endSession(roomId, code, playerToken, "この部屋の席がなくなりました。参加し直してください。");
        return;
      }
      setError(null);
      setupRoom(roomId, playerId, playerToken, seatIndex, data.room, data.gameState);
    } catch (e) {
      if (!mounted.current || recovery.current !== seat) return;
      if (e instanceof RoomReadError && (e.status === 404 || e.status === 410)) {
        endSession(roomId, code, playerToken, e.message);
        return;
      }
      setRecoveryCode(code);
      setError("席を確保しました。部屋を再読み込みしてください。");
      syncRoomUrl(code);
    }
  }, [endSession, setupRoom, syncRoomUrl]);

  const retryConnection = useCallback(async () => {
    if (!recovery.current || loading) return;
    setLoading(true);
    try {
      await connectSeat(recovery.current);
    } finally {
      setLoading(false);
    }
  }, [connectSeat, loading]);

  const completeJoinWithCode = useCallback(
    async (code: string, displayName: string, resumeOnly = false) => {
      const normalizedCode = normalizeRoomCodeInput(code);
      pendingUrlJoinRef.current = normalizedCode || code;
      setAutoJoinFailureCode(null);
      setLoading(true);
      setError(null);
      try {
        const trimmedName = displayName.trim();
        if (!resumeOnly && !trimmedName) {
          throw new Error("プレイヤー名を入力してください");
        }
        const handed = resumeOnly ? takeRoomHandoff(normalizedCode, gameSlug) : undefined;
        const result = handed ?? await joinRoom(code, trimmedName, resumeOnly);
        if (!mounted.current || pendingUrlJoinRef.current !== normalizedCode) return;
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
        if (!handed) roomEvent(result.resumed ? "room_resume" : "room_join", result.gameSlug);
        const seatName = result.players.find(p => p.seatIndex === result.seatIndex)?.displayName || trimmedName;
        savePendingJoin(result.code, seatName, {
          roomId: result.roomId,
          playerId: result.playerId,
          seatIndex: result.seatIndex,
        });
        if (follow === "redirect") {
          prepareRoomHandoff(result);
          clearSession();
          router.replace(
            `${playPath(result.gameSlug)}?room=${encodeURIComponent(result.code)}`
          );
          return;
        }
        await connectSeat(result);
      } catch (e) {
        if (resumeOnly) roomEvent("room_resume_failed", gameSlug);
        setAutoJoinFailureCode(normalizedCode || code);
        setError(e instanceof Error ? e.message : "部屋への参加に失敗しました");
      } finally {
        setLoading(false);
        pendingUrlJoinRef.current = null;
      }
    },
    [gameSlug, connectSeat, clearSession, router]
  );

  const joinCodeFromUrl = useMemo(() => {
    if (isSpectating) return null;
    const raw = searchParams.get("room");
    if (!raw) return null;
    const normalized = normalizeRoomCodeInput(raw);
    return normalized.length >= 6 ? normalized : null;
  }, [isSpectating, searchParams]);

  const autoJoinGaveUp =
    autoJoinFailureCode != null && autoJoinFailureCode === joinCodeFromUrl;

  // localStorage / sessionStorage は SSR では読めない。初回描画で参照すると
  // PendingJoinConnecting（部屋に入る）と OnlineSetupPanel（ゲーム名）が食い違い、
  // ?room= 付きのハイドレーションで Recoverable Error（1 Issue）になる。
  // useSyncExternalStore の server snapshot を false にして、ハイドレーション中は SSR と同じく false。
  const storageReady = useSyncExternalStore(
    subscribeStorageReady,
    getStorageReadyClient,
    getStorageReadyServer
  );

  const completingPendingJoin = useMemo(() => {
    if (autoJoinGaveUp || error) return false;
    if (watchCode !== null) return !room || room.code !== normalizeRoomCodeInput(watchCode) || mySeat >= 0;
    if (!storageReady) return false;
    const pending = pendingJoinMatchesUrlCode(joinCodeFromUrl);
    return shouldResumeFromRoomUrl({
      roomCode: joinCodeFromUrl,
      phase,
      hasRoom: room != null,
      displayName: pending?.displayName ?? null,
      hasToken: !!joinCodeFromUrl && (!!readRoomTokenByCode(joinCodeFromUrl) || hasPendingJoinAttempt(joinCodeFromUrl)),
    });
  }, [autoJoinGaveUp, error, room, phase, joinCodeFromUrl, watchCode, mySeat, storageReady]);

  useEffect(() => {
    if (autoJoinGaveUp || error || recovery.current) return;
    if (pendingUrlJoinRef.current === joinCodeFromUrl) return;
    const pending = pendingJoinMatchesUrlCode(joinCodeFromUrl);
    const displayName = pending?.displayName ?? null;
    if (
      !shouldResumeFromRoomUrl({
        roomCode: joinCodeFromUrl,
        phase,
        hasRoom: room != null,
        displayName,
        hasToken: !!joinCodeFromUrl && (!!readRoomTokenByCode(joinCodeFromUrl) || hasPendingJoinAttempt(joinCodeFromUrl)),
      }) ||
      !joinCodeFromUrl
    ) {
      return;
    }

    pendingUrlJoinRef.current = joinCodeFromUrl;
    queueMicrotask(() => {
      if (mounted.current) void completeJoinWithCode(joinCodeFromUrl, displayName ?? "", true);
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
      savePendingJoin(room.code, isEnglishRoom(room.gameSlug) ? "Player" : "プレイヤー");
    }
    const target = `${playPath(room.gameSlug)}?room=${encodeURIComponent(room.code)}`;
    clearRealtime();
    router.replace(target);
  }, [room, gameSlug, clearRealtime, router]);

  const handleCreate = useCallback(
    async (displayName: string, gameOptions?: Record<string, unknown>) => {
      setLoading(true);
      setError(null);
      try {
        const result = await createRoom(gameSlug, displayName, gameOptions);
        roomEvent("room_create", gameSlug);
        inviteSuccess("create", gameSlug);
        await connectSeat(result);
      } catch (e) {
        setError(e instanceof Error ? e.message : "エラーが発生しました");
      } finally {
        setLoading(false);
      }
    },
    [gameSlug, connectSeat]
  );

  const handleJoin = useCallback(
    async (code: string, displayName: string) => {
      await completeJoinWithCode(code, displayName);
    },
    [completeJoinWithCode]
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
      if (merged && partial.playerCount === undefined) {
        optionsRevRef.current += 1;
        const nextOptions = merged as Record<string, unknown>;
        roomRef.current = { ...current, gameOptions: nextOptions };
        setRoom((prev) =>
          prev ? { ...prev, gameOptions: nextOptions } : prev
        );
      }
      try {
        const saved = await updateRoomGameOptions(current.id, token, partial);
        if (roomRef.current?.id !== current.id || roomRef.current.roundId !== current.roundId) return false;
        optionsRevRef.current += 1;
        const updated = {
          ...roomRef.current,
          gameOptions: saved,
          maxPlayers: typeof saved.playerCount === "number" ? saved.playerCount : roomRef.current.maxPlayers,
        };
        roomRef.current = updated;
        setRoom(updated);
        broadcastGameOptions();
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
          broadcastGameState(data.gameState.version);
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
      broadcastGameOptions();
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

  const handleManageSeat = useCallback(async (action: "release" | "takeover", seat: number) => {
    const token = playerTokenRef.current;
    if (!token || !room?.roundId) return false;
    const ok = await manageSeat(room.id, token, room.roundId, action, seat);
    if (roomRef.current?.id !== room.id) return false;
    broadcastGameOptions();
    await refreshRoom(room.id);
    return ok;
  }, [room, broadcastGameOptions, refreshRoom]);

  const handleLeave = useCallback(async () => {
    const token = playerTokenRef.current;
    if (!room?.roundId || !token || leaveInFlight.current) return;
    leaveInFlight.current = true;
    setLeaving(true);
    setError(null);
    try {
      await leaveRoom(room.id, token, room.roundId);
      if (!mounted.current || roomRef.current?.id !== room.id || playerTokenRef.current !== token) return;
      broadcastGameOptions();
      clearPendingJoin();
      reset();
      setAutoJoinFailureCode(room.code);
      router.replace(playPath(gameSlug), { scroll: false });
    } catch (e) {
      if (roomRef.current?.id === room.id && playerTokenRef.current === token) {
        setError(e instanceof Error ? e.message : "退出できませんでした");
        void refreshRoom(room.id);
      }
    } finally {
      leaveInFlight.current = false;
      setLeaving(false);
    }
  }, [room, broadcastGameOptions, reset, router, gameSlug, refreshRoom]);

  const [endingMatch, setEndingMatch] = useState(false);
  const roundId = room?.roundId;
  const roomId = room?.id;
  /** 投了、または相手が戻らないときの終了 */
  const handleEndMatch = useCallback(async (kind: ForfeitKind) => {
    const token = playerTokenRef.current;
    if (!roomId || !roundId || !token) return;
    setEndingMatch(true);
    setEndMatchError(null);
    try {
      await forfeitRoomMatch(roomId, token, roundId, kind);
    } catch (e) {
      if (roomRef.current?.roundId === roundId) setEndMatchError(e instanceof Error ? e.message : "対局を終えられませんでした");
    }
    await refreshRoom(roomId);
    if (roomRef.current?.id === roomId && roomRef.current.roundId === roundId) broadcastGameState(versionRef.current);
    setEndingMatch(false);
  }, [roomId, roundId, refreshRoom, broadcastGameState]);

  const applyServerMoveSuccess = useCallback(
    (
      serverState: GameState,
      serverVersion: number,
      serverCurrentPlayer: number | null
    ) => {
      // 応答より先に Realtime・ポーリングで新しい版（相手の次の手など）を受け取っていたら、
      // 古い応答で盤面を巻き戻さない（「打った手が一瞬戻る」の原因だった）。
      if (serverVersion <= versionRef.current) {
        clearConflictNotice(versionRef.current);
        return;
      }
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
      broadcastGameState(serverVersion);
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

      return sendRoomMove(room.id, token, move, expectedVersion, room.roundId)
        .then((serverResult) => {
          if (roomRef.current?.id !== room.id || roomRef.current.roundId !== room.roundId || playerTokenRef.current !== token) return;
          applyServerMoveSuccess(
            serverResult.state as GameState,
            serverResult.version,
            serverResult.currentPlayer
          );
          pendingMoveRef.current = false;
          setMovePending(false);
        })
        .catch((e) => {
          if (roomRef.current?.id !== room.id || roomRef.current.roundId !== room.roundId || playerTokenRef.current !== token) return;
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
            // 版番号だけを先に進めると、同じ版の正しい状態を取り直しても
            // 「新しくない」と判定されて適用されなくなるため、印だけ残して取り直す。
            conflictAtVersionRef.current = nextVersion;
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
              broadcastGameState(rollback.version);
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
        const rollback: MoveRollback = {
          state: liveState,
          version: versionRef.current,
          currentPlayer,
          phase,
        };
        if (slug !== "king-and-spy") {
          return sendMovePipeline(move, rollback.version, rollback);
        }
        const view = liveState as import("@/lib/play/king-and-spy/types").KingAndSpyViewState;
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
    if (room?.gameSlug && isOnlineSecretGame(room.gameSlug) && gameState && "committedReady" in gameState) {
      return gameState.phase !== "game-over" && !gameState.committedReady[mySeat];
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
  const attention = onlineAttention({ phase, isSpectating, isMyTurn, isHost, canStart });
  useAttentionTitle(attention && attentionTitle(attention, isEnglishRoom(gameSlug)));

  const rematchLoading = isOnlineRematchLoading(
    loading,
    phase,
    room?.status,
    gameState?.phase
  );

  const forfeit = useMemo(() => readForfeit(gameState), [gameState]);
  // 途中終了でも、各ゲームには直前の盤面を「対局中」のまま渡す。結果と再戦は OnlineMatchFrame が出す。
  const shownGameState = useMemo(
    () => (gameState && forfeit ? stateBeforeForfeit(gameState, forfeit) : gameState),
    [gameState, forfeit]
  );
  const shownPhase: OnlinePhase = forfeit ? "playing" : phase;

  const matchControl = useMemo(() => {
    const playing = phase === "playing" && mySeat >= 0 && gameState !== null;
    if (!playing && !forfeit) return null;
    return {
      players,
      mySeat,
      maxPlayers,
      version,
      opponentAway,
      canAbandon: version === abandonVersion,
      busy: endingMatch || movePending,
      error: endMatchError,
      endMatch: (kind: ForfeitKind) => void handleEndMatch(kind),
      ended: forfeit && {
        forfeit,
        online: { room, mySeat, isHost, rematchLoading, readyUpdating, leaving, error, handleRematchReady, handleLeave, handleRematch },
      },
    };
  }, [
    phase, mySeat, maxPlayers, gameState, forfeit, players, version, opponentAway, abandonVersion, endingMatch, movePending,
    endMatchError, handleEndMatch, room, isHost, rematchLoading, readyUpdating, leaving, error,
    handleRematchReady, handleLeave, handleRematch,
  ]);
  useEffect(() => {
    setOnlineMatchControl(matchControl);
  }, [matchControl]);
  useEffect(() => () => setOnlineMatchControl(null), []);

  return useMemo(
    () => ({
      phase: shownPhase,
      room,
      gameState: shownGameState,
      version,
      currentPlayer,
      myPlayerId: resolvedPlayerId,
      mySeat,
      isHost,
      isMyTurn,
      players,
      maxPlayers,
      canStart,
      isSpectating,
      error,
      loading,
      rematchLoading,
      readyUpdating,
      leaving,
      movePending,
      moveError,
      roomSyncReady,
      handleCreate,
      handleJoin,
      handleUpdateGameOptions,
      handleStart,
      handleRematch,
      handleRematchReady,
      handleLeave,
      handleManageSeat,
      handleMove,
      reset,
      refreshRoom,
      joinCodeFromUrl,
      recoveryCode,
      retryConnection,
      completingPendingJoin,
    }),
    [
      shownPhase,
      room,
      shownGameState,
      version,
      currentPlayer,
      resolvedPlayerId,
      mySeat,
      isHost,
      isMyTurn,
      players,
      maxPlayers,
      canStart,
      isSpectating,
      error,
      loading,
      rematchLoading,
      readyUpdating,
      leaving,
      movePending,
      moveError,
      roomSyncReady,
      handleCreate,
      handleJoin,
      handleUpdateGameOptions,
      handleStart,
      handleRematch,
      handleRematchReady,
      handleLeave,
      handleManageSeat,
      handleMove,
      reset,
      refreshRoom,
      joinCodeFromUrl,
      recoveryCode,
      retryConnection,
      completingPendingJoin,
    ]
  );
}

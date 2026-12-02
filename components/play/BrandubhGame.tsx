"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import { OnlineAttackSeatPicker } from "@/components/play/shared/OnlineAttackSeatPicker";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  boardFrameClass,
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  LAST_MOVE_RING_CLASS,
  LEGAL_CELL_RING_CLASS,
  LEGAL_DOT_CLASS,
  PIECE_IN_CLASS,
  PLAY_STACK_CLASS,
  SELECTED_RING_CLASS,
} from "@/components/play/shared/board-ui";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import {
  BrandubhFxLayer,
  isBrandubhFxTarget,
  useBrandubhFx,
} from "@/components/play/brandubh/BrandubhFx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineAttackSeat } from "@/hooks/useOnlineAttackSeat";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { useCpuTurnScheduler, useLocalCpuMatch, useStateRef, localCpuTurnLabel } from "@/hooks/useLocalCpuMatch";
import {
  type AttackSeat,
  parseAttackSeat,
  roleForAttackSeat,
  seatForAttackRole,
} from "@/lib/online/game-options";
import type { BrandubhOnlineState, BrandubhWinReason } from "@/lib/online/move-types";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import {
  formatSeatLabel,
  formatWinnersWithNames,
} from "@/lib/online/player-labels";
import type { PlayMode } from "@/lib/online/types";
import { chooseMove } from "@/lib/play/brandubh/ai";
import { LIMIT, SIZE, THRONE, applyBrandubhMove, brandubhMoves, initialBrandubh, isEscape, type Move } from "@/lib/play/brandubh";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing";

const PLAYER_LABELS = ["攻め側", "守り側"] as const;

const REASONS: Record<BrandubhWinReason, string> = {
  escape: "王が四隅の脱出マスに到達しました。",
  "king-captured": "王が捕獲されました。",
  blocked: "次の手番で動かせる駒がありません。",
  limit: "200手に達しました。",
};

const GAME_DESCRIPTION =
  "王を四隅へ逃がす守り側と、王の捕獲を狙う攻め側に分かれて遊ぶ伝統ゲーム。";

export function BrandubhGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("brandubh");
  const { attackSeat, onAttackSeatChange } = useOnlineAttackSeat(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [{ state, lastMove }, setPosition] = useState(() => ({
    state: initialBrandubh(),
    lastMove: null as Move | null,
  }));
  const [selected, setSelected] = useState<number | null>(null);
  const [lastLocalKind, setLastLocalKind] =
    useState<LocalMatchSetupKind>("pvp");

  const isOnlinePlay =
    online.phase === "playing" || online.phase === "finished";

  const {
    matchKind,
    cpuDifficulty,
    setCpuDifficulty,
    cpuThinking,
    humanTurn,
    prepareLocalStart,
    humanSeat,
    humanSeatPreference,
    setHumanSeatPreference,
    isCpuMatch,
  } = useLocalCpuMatch({
    mode,
    setPlayMode,
    isOnline: isOnlinePlay,
    localActive: localPhase === "playing",
    gameOver: state.result !== null,
    turnPlayer: state.current,
  });

  const stateRef = useStateRef(state);

  useEffect(() => {
    if (
      online.room?.code &&
      (online.phase === "waiting" ||
        online.phase === "playing" ||
        online.phase === "finished")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    }
  }, [online.room?.code, online.phase, setPlayMode]);

  const applyMove = useCallback((snapshot: typeof state, move: Move) => {
    setPosition((position) => {
      if (position.state !== snapshot) return position;
      const next = applyBrandubhMove(snapshot, move);
      return next === snapshot ? position : { state: next, lastMove: move };
    });
  }, []);

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef,
    chooseMove,
    applyMove,
    canActOnSnapshot: (snapshot) =>
      localPhase === "playing" && snapshot.result === null,
  });

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      setLastLocalKind(kind);
      recordLocalPlay();
      prepareLocalStart(kind);
      setPosition({ state: initialBrandubh(), lastMove: null });
      setSelected(null);
      setLocalPhase("playing");
    },
    [recordLocalPlay, prepareLocalStart]
  );

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as BrandubhOnlineState | null;

  const sessionAttackSeat: AttackSeat = useMemo(() => {
    if (!isOnline) return 0;
    if (
      onlineState &&
      (onlineState.attackSeat === 0 || onlineState.attackSeat === 1)
    ) {
      return onlineState.attackSeat;
    }
    if (
      onlineState &&
      (onlineState.phase === "playing" || onlineState.phase === "game-over")
    ) {
      return parseAttackSeat(online.room?.gameOptions);
    }
    return attackSeat;
  }, [isOnline, onlineState, online.room?.gameOptions, attackSeat]);

  const activeBoard =
    isOnline && onlineState ? onlineState.board : state.board;
  const activeCurrent =
    isOnline && onlineState ? onlineState.current : state.current;
  const activePly = isOnline && onlineState ? onlineState.ply : state.ply;
  const activeResult = isOnline && onlineState
    ? onlineState.phase === "game-over"
      ? {
          winner: onlineState.winner,
          reason: onlineState.winReason ?? "limit",
        }
      : null
    : state.result;
  const activeLastMove = isOnline ? null : lastMove;

  const playCore = useMemo(
    () => ({
      board: activeBoard,
      current: activeCurrent,
      ply: activePly,
      result: null as typeof state.result,
    }),
    [activeBoard, activeCurrent, activePly]
  );

  const { fx, finale } = useBrandubhFx(
    isOnline && onlineState
      ? {
          board: onlineState.board,
          current: onlineState.current,
          ply: onlineState.ply,
          result:
            onlineState.phase === "game-over"
              ? {
                  winner: onlineState.winner,
                  reason: onlineState.winReason ?? "limit",
                }
              : null,
        }
      : state
  );

  const sfxCells = useMemo(
    () => activeBoard.map((p) => (p ? `${p.player}${p.king ? "k" : ""}` : null)),
    [activeBoard]
  );
  usePieceMoveSfx(sfxCells, {
    place: "wood-place",
    slide: "slide",
    landDelayMs: fx?.slideMs ?? 0,
    captureStepMs: 120,
  });
  useSfxOnChange(activeResult?.reason ?? null, (reason) => {
    if (reason === "escape") playSfx("sparkle", { delayMs: fx?.slideMs ?? 0 });
  });

  const myRole = useMemo((): 0 | 1 | null => {
    if (!isOnline || online.mySeat < 0) return null;
    return roleForAttackSeat(online.mySeat, sessionAttackSeat);
  }, [isOnline, online.mySeat, sessionAttackSeat]);

  const canInteract =
    !activeResult &&
    (isOnline
      ? online.isMyTurn && myRole === activeCurrent
      : humanTurn && !cpuThinking);

  const activeSelected = isOnline && !online.isMyTurn ? null : selected;

  const targets = useMemo(() => {
    if (activeResult || !canInteract) return new Set<number>();
    if (activeSelected === null) return new Set<number>();
    return new Set(brandubhMoves(playCore, activeSelected).map(({ to }) => to));
  }, [activeResult, canInteract, activeSelected, playCore]);

  const selectCell = useCallback(
    (index: number) => {
      if (activeResult) return;
      if (isOnline && (!online.isMyTurn || myRole !== activeCurrent)) return;
      if (!isOnline && (!humanTurn || cpuThinking)) return;

      if (activeSelected !== null && targets.has(index)) {
        if (isOnline) {
          void online.handleMove({
            type: "brandubh",
            from: activeSelected,
            to: index,
          });
          setSelected(null);
          return;
        }
        applyMove(state, { from: activeSelected, to: index });
        setSelected(null);
        return;
      }

      if (activeBoard[index]?.player === activeCurrent) {
        setSelected(activeSelected === index ? null : index);
      } else {
        setSelected(null);
      }
    },
    [
      activeResult,
      isOnline,
      online,
      myRole,
      activeCurrent,
      humanTurn,
      cpuThinking,
      activeSelected,
      targets,
      state,
      applyMove,
      activeBoard,
    ]
  );

  const roomPlayers = isOnline ? online.players : [];

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelected(null);
    setPosition({ state: initialBrandubh(), lastMove: null });
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") ||
    online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart({ gameOptions: { attackSeat } })}
        extra={
          <OnlineAttackSeatPicker
            players={online.players}
            value={attackSeat}
            onChange={online.isHost ? onAttackSeatChange : undefined}
            readOnly={!online.isHost}
          />
        }
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="タフル"
        description={GAME_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) =>
          kind === "cpu" ? (
            <LocalCpuSetupExtra
              kind={kind}
              difficulty={cpuDifficulty}
              onDifficultyChange={setCpuDifficulty}
              humanSeat={humanSeatPreference}
              onHumanSeatChange={setHumanSeatPreference}
              seatLabels={{ first: "攻め側（先手）", second: "守り側（後手）" }}
            />
          ) : null
        }
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
      />
    );
  }

  const isGameOver = isOnline
    ? online.phase === "finished" && onlineState?.phase === "game-over"
    : activeResult !== null;

  const winnerSeats =
    isGameOver && activeResult && activeResult.winner !== null
      ? isOnline
        ? [seatForAttackRole(activeResult.winner, sessionAttackSeat)]
        : [activeResult.winner]
      : null;

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ gameOptions: { attackSeat } }),
    reset
  );

  const turnSeat = isOnline
    ? seatForAttackRole(activeCurrent, sessionAttackSeat)
    : activeCurrent;

  const playerLabel = (player: 0 | 1) =>
    isCpuMatch ? `${player === humanSeat ? "あなた" : "CPU"}（${PLAYER_LABELS[player]}）` : PLAYER_LABELS[player];

  return (
    <div className={`${PLAY_STACK_CLASS} mx-auto max-w-lg`}>
      {isGameOver && activeResult && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winnerSeats ?? []}
          winnersLabel={
            isOnline && winnerSeats
              ? formatWinnersWithNames(roomPlayers, winnerSeats)
              : activeResult.winner !== null
                ? playerLabel(activeResult.winner)
                : undefined
          }
          draw={activeResult.winner === null}
          details={
            <p className="text-fg-muted">
              {REASONS[activeResult.reason as BrandubhWinReason]}
            </p>
          }
          {...(isOnline ? replayProps : { onReplay: () => startLocal(lastLocalKind) })}
          replayExtra={
            isOnline && online.isHost ? (
              <OnlineAttackSeatPicker
                players={roomPlayers}
                value={attackSeat}
                onChange={onAttackSeatChange}
              />
            ) : undefined
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          compact
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={turnSeat}
          playerLabel={
            isOnline
              ? formatSeatLabel(
                  roomPlayers,
                  turnSeat,
                  PLAYER_LABELS[activeCurrent]
                )
              : localCpuTurnLabel(
                  matchKind,
                  activeCurrent,
                  humanSeat,
                  playerLabel(activeCurrent)
                )
          }
          stats={[
            `${activePly}/${LIMIT}手`,
            isOnline && myRole !== null
              ? `あなたは${PLAYER_LABELS[myRole]}`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          action={
            cpuThinking
              ? "思考中…"
              : isOnline && !online.isMyTurn
                ? "相手の手番です"
                : activeSelected === null
                  ? "駒を選択"
                  : "移動先を選択"
          }
        />
      )}

      <p className="text-sm text-fg-muted">攻め側：攻　守り側：王・守　◇：脱出マス　◆：玉座</p>
      <div data-board className={boardFrameClass("wood", "w-full p-1.5 sm:p-2.5")}>
        <div className="overflow-x-auto p-1" role="group" aria-label="盤面">
          <div className="relative grid min-w-[308px] grid-cols-7 rounded-sm bg-board-line/80 ring-1 ring-board-ink/70">
            {activeBoard.map((piece, index) => {
              const target = targets.has(index);
              const row = Math.floor(index / SIZE);
              const col = index % SIZE;
              const escape = isEscape(index);
              const throne = index === THRONE;
              const isSelected = activeSelected === index;
              const justMoved = activeLastMove?.to === index;
              const animating = isBrandubhFxTarget(fx, index);
              const isLast = justMoved || activeLastMove?.from === index;
              const highlight = isSelected ? SELECTED_RING_CLASS : target ? LEGAL_CELL_RING_CLASS : isLast ? LAST_MOVE_RING_CLASS : "";
              const tile = escape || throne
                ? "from-board-wood-light to-board-wood"
                : (row + col) % 2 === 0 ? "from-board-maple to-board-maple-dark" : "from-board-kaya to-board-kaya-dark";
              const landmark = escape ? "脱出マス" : throne ? "玉座" : "";
              const label = piece ? `${PLAYER_LABELS[piece.player]}の${piece.king ? "王" : "兵"}` : landmark || "空き";
              return (
                <button
                  key={index}
                  type="button"
                  disabled={isGameOver || !canInteract}
                  aria-pressed={isSelected}
                  aria-label={`${row + 1}行${col + 1}列、${label}${piece && landmark ? `、${landmark}` : ""}${target ? "、移動先" : ""}${isLast ? "、直前の一手" : ""}`}
                  onClick={() => selectCell(index)}
                  className={`relative grid aspect-square min-h-11 min-w-11 place-items-center border-b border-r border-board-line/70 bg-gradient-to-br ${tile} ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${highlight}`}
                >
                  {(escape || throne) && (
                    <span aria-hidden className={`pointer-events-none absolute rounded-sm ${escape ? "size-[46%] rotate-45 border-2 border-board-kaya" : "size-[62%] rotate-45 border border-board-kaya bg-board-maple/80"}`} />
                  )}
                  {piece ? (
                    <span aria-hidden className={`pointer-events-none relative grid size-[74%] place-items-center rounded-full border bg-gradient-to-br font-bold leading-none shadow-md ${justMoved && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""} ${
                      piece.king
                        ? "z-[1] border-board-wood-dark from-board-kaya-hi to-board-maple-dark font-serif text-xl text-board-ink ring-2 ring-inset ring-board-wood sm:text-2xl"
                        : piece.player === 0
                          ? "border-board-ink from-board-wood to-board-ink text-sm text-board-kaya"
                          : "border-board-wood-light from-board-kaya-hi to-board-kaya-dark text-sm text-board-ink"
                    }`}>
                      {piece.king ? "王" : piece.player === 0 ? "攻" : "守"}
                    </span>
                  ) : target ? (
                    <span aria-hidden className={`relative ${LEGAL_DOT_CLASS} size-[20%]`} />
                  ) : null}
                </button>
              );
            })}
            <BrandubhFxLayer fx={fx} finale={finale} />
          </div>
        </div>
      </div>

      {isOnline ? (
        <p className="text-center text-xs text-fg-subtle">
          攻め側が先手（部屋で役割を決めます）
        </p>
      ) : null}
    </div>
  );
}
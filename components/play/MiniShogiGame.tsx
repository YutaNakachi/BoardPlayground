"use client";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { ShogiPieceTile } from "@/components/play/shared/ShogiPieceTile";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  LEGAL_DOT_CLASS,
  PIECE_IN_CLASS,
  PIECE_TRANSITION_CLASS,
  PLAY_STACK_CLASS,
  SELECTED_RING_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  HandPulse,
  MiniShogiFxLayer,
  isMiniShogiFxTarget,
  useMiniShogiFx,
} from "@/components/play/mini-shogi/MiniShogiFx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { MiniShogiOnlineState } from "@/lib/online/moves";
import {
  formatSeatLabel,
  formatWinnersWithNames,
} from "@/lib/online/player-labels";
import type { PlayMode } from "@/lib/online/types";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { chooseMiniShogiMove } from "@/lib/play/ai/mini-shogi";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  applyMiniShogiMove,
  isMiniKingInCheck,
  miniShogiHandLabel,
  miniShogiMoves,
  miniShogiPieceLabel,
  miniShogiStatus,
  movesToSquare,
  needsPromotionChoice,
  initialMiniShogiState,
  type Droppable,
  type MiniShogiMove,
  type MiniShogiState,
  type MiniShogiStatus,
} from "@/lib/play/mini-shogi";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyCell = (cell: number | null) => cell === null;

const SETUP_DESCRIPTION =
  "5×5の将棋です。敵陣の最奥段に入る・出るとき成れます。玉を詰めるか取れば勝ちです。同じ局面が4回現れると後手の勝ちです。";

const PLAYER_LABELS = ["先手（▲）", "後手（▽）"] as const;

function resultMessage(status: MiniShogiStatus): string {
  switch (status.kind) {
    case "checkmate":
      return "王手を防ぐ手がありません（詰み）。";
    case "king-captured":
      return "玉を取りました。";
    case "repetition":
      return "同じ局面が4回現れたため、後手の勝ちです（千日手）。";
    default:
      return "";
  }
}

function endReasonFromWinner(
  state: MiniShogiState,
  winner: number
): string {
  const status = miniShogiStatus(state);
  if (status.kind !== "playing") return resultMessage(status);
  return winner === 0 ? "先手の勝ちです。" : "後手の勝ちです。";
}

function HandPanel({
  playerIndex,
  hand,
  isCurrent,
  dropPiece,
  onHandPiece,
  pulse,
}: {
  playerIndex: number;
  hand: Record<Droppable, number>;
  isCurrent: boolean;
  dropPiece: Droppable | null;
  onHandPiece: (piece: Droppable) => void;
  /** 駒が入った瞬間に枠を光らせる（演出用のキー） */
  pulse: number;
}) {
  const droppables = (Object.keys(hand) as Droppable[]).filter((p) => hand[p] > 0);
  const style = getPlayerTurnStyle(playerIndex);

  return (
    <section
      className={`relative mx-auto max-w-sm rounded-xl border px-3 py-2 transition-colors motion-reduce:transition-none ${
        isCurrent
          ? `${style.sectionBorder} ${style.sectionBg}`
          : "border-surface-border bg-surface-raised/80 opacity-80"
      }`}
    >
      <HandPulse pulse={pulse} player={playerIndex as 0 | 1} />
      <h3 className="mb-2 text-sm font-medium text-fg-muted">
        持ち駒（{PLAYER_LABELS[playerIndex]}）
      </h3>
      <div className="flex flex-wrap gap-2">
        {droppables.length === 0 ? (
          <span className="text-sm text-fg-subtle">なし</span>
        ) : (
          droppables.map((piece) => {
            const active = isCurrent && dropPiece === piece;
            return (
              <button
                key={piece}
                type="button"
                disabled={!isCurrent}
                onClick={() => onHandPiece(piece)}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1 transition motion-reduce:transition-none ${CELL_FOCUS_CLASS} ${isCurrent && !active ? "hover:border-white/30 hover:bg-surface-overlay" : ""} ${
                  active
                    ? `ring-1 ${style.sectionRing} ${style.sectionBorder}`
                    : "border-surface-border bg-surface"
                } ${!isCurrent ? "cursor-default" : ""}`}
              >
                <ShogiPieceTile
                  label={miniShogiHandLabel(piece)}
                  player={playerIndex as 0 | 1}
                  size="hand"
                />
                <span className="text-sm font-medium text-slate-300">×{hand[piece]}</span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

export function MiniShogiGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("mini-shogi");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [state, setState] = useState<MiniShogiState>(initialMiniShogiState);
  const [selected, setSelected] = useState<number | null>(null);
  const [dropPiece, setDropPiece] = useState<Droppable | null>(null);
  const [localWinner, setLocalWinner] = useState<number | null>(null);
  const [endReason, setEndReason] = useState<string>("");
  const [pendingPromotion, setPendingPromotion] = useState<MiniShogiMove[] | null>(null);

  const isOnlinePlay =
    online.phase === "playing" || online.phase === "finished";

  const {
    matchKind,
    cpuDifficulty,
    setCpuDifficulty,
    humanTurn,
    cpuThinking,
    cpuSeat,
    prepareLocalStart,
    humanSeat,
    humanSeatPreference,
    setHumanSeatPreference,
  } = useLocalCpuMatch({
    mode,
    setPlayMode,
    isOnline: isOnlinePlay,
    localActive: localPhase === "playing" || localPhase === "game-over",
    gameOver: localPhase === "game-over",
    turnPlayer: state.current,
  });

  const localSnapshotRef = useStateRef(state);

  useEffect(() => {
    if (
      online.room?.code &&
      (online.phase === "waiting" || online.phase === "playing")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    }
  }, [online.room?.code, online.phase, setPlayMode]);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      prepareLocalStart(kind);
      const base = initialMiniShogiState();
      const starter =
        kind === "pvp" ? resolveFirstPlayerChoice(localFirstChoice, 2) : 0;
      setState({ ...base, current: starter as MiniShogiState["current"] });
      setSelected(null);
      setDropPiece(null);
      setLocalWinner(null);
      setEndReason("");
      setPendingPromotion(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
  );

  const isOnline =
    online.phase === "playing" || online.phase === "finished";
  const onlineState = online.gameState as MiniShogiOnlineState | null;

  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";
  const activeWinner =
    isOnline && onlineState ? onlineState.winner : localWinner;

  const boardState: MiniShogiState =
    isOnline && onlineState
      ? onlineState
      : state;

  const moves = useMemo(
    () =>
      activePhase === "playing"
        ? miniShogiMoves(boardState)
        : [],
    [activePhase, boardState]
  );

  const destinations = useMemo(() => {
    if (dropPiece) {
      return moves.filter((m) => m.kind === "drop" && m.piece === dropPiece);
    }
    if (selected == null) return [];
    return moves.filter((m) => m.kind === "move" && m.from === selected);
  }, [moves, selected, dropPiece]);

  const currentPlayer = boardState.current;
  const inCheck = useMemo(
    () =>
      activePhase === "playing" &&
      isMiniKingInCheck(boardState.board, currentPlayer),
    [activePhase, boardState.board, currentPlayer]
  );

  const finishIfNeeded = useCallback((next: MiniShogiState) => {
    const status = miniShogiStatus(next);
    if (status.kind !== "playing") {
      setLocalWinner(status.winner);
      setEndReason(resultMessage(status));
      setLocalPhase("game-over");
      return true;
    }
    return false;
  }, []);

  const applyLocal = useCallback(
    (move: MiniShogiMove) => {
      const next = applyMiniShogiMove(state, move);
      setState(next);
      setSelected(null);
      setDropPiece(null);
      setPendingPromotion(null);
      finishIfNeeded(next);
    },
    [state, finishIfNeeded]
  );

  const applyMove = useCallback(
    (move: MiniShogiMove) => {
      if (isOnline) {
        void online.handleMove({ type: "mini-shogi", move });
        setSelected(null);
        setDropPiece(null);
        setPendingPromotion(null);
        return;
      }
      applyLocal(move);
    },
    [isOnline, online, applyLocal]
  );

  const applyCpuMiniShogi = useCallback(
    (snapshot: MiniShogiState, move: MiniShogiMove) => {
      if (localPhase !== "playing") return;
      const next = applyMiniShogiMove(snapshot, move);
      setState(next);
      setSelected(null);
      setDropPiece(null);
      setPendingPromotion(null);
      finishIfNeeded(next);
    },
    [localPhase, finishIfNeeded]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseMiniShogiMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuMiniShogi,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const onSquare = useCallback(
    (index: number) => {
      if (activePhase !== "playing" || pendingPromotion) return;
      if (isOnline && !online.isMyTurn) return;
      if (!isOnline && (!humanTurn || cpuThinking)) return;

      const destMoves = dropPiece
        ? destinations.filter((m) => m.to === index)
        : selected != null
          ? movesToSquare(moves, selected, index)
          : [];

      if (destMoves.length === 1) {
        applyMove(destMoves[0]);
        return;
      }
      if (destMoves.length === 2 && needsPromotionChoice(destMoves)) {
        setPendingPromotion(destMoves);
        return;
      }

      const piece = boardState.board[index];
      if (piece && piece.player === currentPlayer) {
        if (moves.some((m) => m.kind === "move" && m.from === index)) {
          setDropPiece(null);
          setPendingPromotion(null);
          setSelected(index);
        }
        return;
      }

      setSelected(null);
      setDropPiece(null);
      setPendingPromotion(null);
    },
    [
      activePhase,
      pendingPromotion,
      isOnline,
      online.isMyTurn,
      dropPiece,
      destinations,
      selected,
      moves,
      applyMove,
      boardState.board,
      currentPlayer,
      humanTurn,
      cpuThinking,
    ]
  );

  const onHandPiece = useCallback(
    (piece: Droppable) => {
      if (activePhase !== "playing") return;
      if (isOnline && !online.isMyTurn) return;
      if (!isOnline && (!humanTurn || cpuThinking)) return;
      if (boardState.hands[currentPlayer][piece] <= 0) return;
      setSelected(null);
      setPendingPromotion(null);
      setDropPiece((prev) => (prev === piece ? null : piece));
    },
    [
      activePhase,
      isOnline,
      online.isMyTurn,
      boardState.hands,
      currentPlayer,
      humanTurn,
      cpuThinking,
    ]
  );

  const ownerCells = useMemo(
    () => boardState.board.map((piece) => (piece ? piece.player : null)),
    [boardState.board]
  );
  const lastPlaced = useLastPlaced(ownerCells, isEmptyCell);
  const { fx, finale, handPulse } = useMiniShogiFx(
    boardState.board,
    activePhase === "game-over" ? activeWinner as 0 | 1 | null : null
  );
  // 駒を指す「パチッ」・取る音。成ったらきらめき
  const sfxCells = useMemo(
    () =>
      boardState.board.map((p) =>
        p ? `${p.player}${p.type}${p.promoted ? "+" : ""}` : null
      ),
    [boardState.board]
  );
  usePieceMoveSfx(sfxCells, { place: "wood-place", landDelayMs: fx?.kind === "move" ? 260 : 0 });
  useSfxOnChange(fx?.id ?? null, () => {
    if (fx && fx.after.promoted && !fx.before.promoted) playSfx("sparkle", { delayMs: 320 });
  });
  const roomPlayers = isOnline ? online.players : [];

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelected(null);
    setDropPiece(null);
    setLocalWinner(null);
    setEndReason("");
    setPendingPromotion(null);
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") || online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart({ firstPlayer })}
        extra={
          <OnlineFirstPlayerPicker
            players={online.players}
            value={firstPlayer}
            onChange={online.isHost ? onFirstPlayerChange : undefined}
            readOnly={!online.isHost}
          />
        }
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="5五将棋"
        description={SETUP_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) =>
          kind === "pvp" ? (
            <LocalFirstPlayerPicker
              value={localFirstChoice}
              onChange={setLocalFirstChoice}
            />
          ) : (
            <LocalCpuSetupExtra
              kind={kind}
              difficulty={cpuDifficulty}
              onDifficultyChange={setCpuDifficulty}
              humanSeat={humanSeatPreference}
              onHumanSeatChange={setHumanSeatPreference}
            />
          )
        }
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
      />
    );
  }

  const isGameOver = activePhase === "game-over" && activeWinner !== null;
  const winners = isGameOver ? [activeWinner!] : null;
  const current = boardState.current;
  const canInteract =
    (isOnline ? online.isMyTurn : humanTurn && !cpuThinking) && !isGameOver;

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  const displayEndReason =
    isOnline && onlineState && activeWinner !== null
      ? endReasonFromWinner(onlineState, activeWinner)
      : endReason;

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && winners && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          winnersLabel={
            isOnline
              ? formatWinnersWithNames(roomPlayers, winners)
              : undefined
          }
          {...replayProps}
          replayExtra={
            isOnline && online.isHost ? (
              <OnlineFirstPlayerPicker
                players={online.players}
                value={firstPlayer}
                onChange={onFirstPlayerChange}
              />
            ) : undefined
          }
          details={<p className="text-fg-muted">{displayEndReason}</p>}
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={current}
          playerLabel={
            isOnline
              ? formatSeatLabel(roomPlayers, current, PLAYER_LABELS[current])
              : localCpuTurnLabel(
                  matchKind,
                  current,
                  humanSeat,
                  PLAYER_LABELS[current]
                )
          }
          action={
            cpuThinking
              ? "CPUの手番…"
              : isOnline && !online.isMyTurn
                ? "相手の手番です"
                : inCheck
                ? "王手"
                : dropPiece
                  ? `${miniShogiHandLabel(dropPiece)}を打つ`
                  : undefined
          }
        />
      )}

      <HandPanel
        playerIndex={1}
        hand={boardState.hands[1]}
        isCurrent={current === 1 && !isGameOver && canInteract}
        dropPiece={dropPiece}
        onHandPiece={onHandPiece}
        pulse={handPulse[1]}
      />

      <div data-board className={boardFrameClass("wood", "max-w-xs p-1.5 sm:max-w-sm sm:p-2")}>
      <div className="relative">
      <div className="grid grid-cols-5 overflow-hidden rounded-md border-l border-t border-board-line/70">
        {boardState.board.map((piece, index) => {
          const isDest = destinations.some((m) => m.to === index);
          const isFrom = selected === index;
          const isLast = lastPlaced.has(index);
          const animating = isMiniShogiFxTarget(fx, index);
          return (
            <button
              key={index}
              type="button"
              onClick={() => onSquare(index)}
              className={`relative flex aspect-square min-h-[3.25rem] items-center justify-center border-b border-r border-board-line/70 sm:min-h-16 ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${
                isLast && !isFrom && !isDest
                  ? "bg-amber-200"
                  : "bg-gradient-to-br from-board-kaya to-board-kaya-dark"
              } ${isFrom ? SELECTED_RING_CLASS : ""} ${
                isDest ? "ring-2 ring-inset ring-lime-500 hover:from-board-kaya-hi hover:to-board-kaya-hi-dark" : ""
              }`}
              aria-label={
                piece
                  ? `${miniShogiPieceLabel(piece)}${isLast ? "（直前の一手）" : ""}`
                  : isDest
                    ? "移動先"
                    : "空マス"
              }
            >
              {piece ? (
                <span
                  className={`inline-flex ${PIECE_TRANSITION_CLASS} ${isLast && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""} ${isFrom ? "-translate-y-0.5 scale-110" : ""}`}
                >
                  <ShogiPieceTile
                    label={miniShogiPieceLabel(piece)}
                    player={piece.player}
                    promoted={piece.promoted && piece.type !== "K" && piece.type !== "G"}
                  />
                </span>
              ) : isDest ? (
                <span className={`${LEGAL_DOT_CLASS} h-[18%] w-[18%] bg-lime-600/90`} />
              ) : null}
            </button>
          );
        })}
      </div>
      <MiniShogiFxLayer fx={fx} finale={finale} />
      </div>
      </div>

      <HandPanel
        playerIndex={0}
        hand={boardState.hands[0]}
        isCurrent={current === 0 && !isGameOver && canInteract}
        dropPiece={dropPiece}
        onHandPiece={onHandPiece}
        pulse={handPulse[0]}
      />

      {pendingPromotion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promotion-title"
        >
          <div className="w-full max-w-xs rounded-xl border border-surface-border bg-surface-raised p-5 shadow-xl">
            <h3 id="promotion-title" className="mb-4 text-center text-lg font-semibold text-slate-100">
              成りますか？
            </h3>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  const move = pendingPromotion.find(
                    (m) => m.kind === "move" && m.promote
                  );
                  if (move) applyMove(move);
                }}
                className="flex-1 rounded-lg bg-accent-strong px-4 py-3 text-sm font-medium text-white hover:bg-accent-strong-hover"
              >
                成る
              </button>
              <button
                type="button"
                onClick={() => {
                  const move = pendingPromotion.find(
                    (m) => m.kind === "move" && !m.promote
                  );
                  if (move) applyMove(move);
                }}
                className="flex-1 rounded-lg border border-surface-border bg-surface px-4 py-3 text-sm font-medium text-slate-200 hover:bg-surface-border/30"
              >
                成らない
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 w-full text-center text-xs text-fg-subtle hover:text-fg-muted"
            >
              キャンセル
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

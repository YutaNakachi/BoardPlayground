"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import { playerPieceClasses } from "@/lib/player-colors";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import type { GravityFourState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import {
  formatSeatLabel,
  formatWinnersWithNames,
  getSeatDisplayName,
} from "@/lib/online/player-labels";
import type { PlayMode } from "@/lib/online/types";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { chooseGravityFourMove } from "@/lib/play/ai/gravity-four";
import {
  dropGravityFour,
  emptyGravityFourBoard,
  GF_COLS,
  GF_ROWS,
  gfDropRow,
  gfIndex,
  gfLegalColumns,
  gravityFourBoardFull,
  gravityFourWinner,
  type Board,
  type Player,
} from "@/lib/play/gravity-four";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyCell = (cell: Board[number]) => cell === null;

export function GravityFourGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("gravity-four");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [board, setBoard] = useState<Board>(emptyGravityFourBoard);
  const [current, setCurrent] = useState<Player>(0);
  const [winner, setWinner] = useState<Player | "draw" | null>(null);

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
    setHumanSeat,
  } = useLocalCpuMatch({
    mode,
    setPlayMode,
    isOnline: isOnlinePlay,
    localActive: localPhase === "playing" || localPhase === "game-over",
    gameOver: localPhase === "game-over",
    turnPlayer: current,
  });

  const localSnapshotRef = useStateRef({ board, current });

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
      setBoard(emptyGravityFourBoard());
      setCurrent(0);
      setWinner(null);
      setLocalPhase("playing");
    },
    [recordLocalPlay, prepareLocalStart]
  );

  const applyCpuDrop = useCallback(
    (snapshot: { board: Board; current: Player }, col: number) => {
      if (localPhase !== "playing") return;
      const next = dropGravityFour(snapshot.board, col, snapshot.current);
      if (!next) return;
      setBoard(next);
      const won = gravityFourWinner(next);
      if (won !== null) {
        setWinner(won);
        setLocalPhase("game-over");
        return;
      }
      if (gravityFourBoardFull(next)) {
        setWinner("draw");
        setLocalPhase("game-over");
        return;
      }
      setCurrent(snapshot.current === 0 ? 1 : 0);
    },
    [localPhase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state: { board, current },
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseGravityFourMove(snapshot.board, snapshot.current, difficulty, cpuSeat),
    applyMove: applyCpuDrop,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as GravityFourState | null;

  const activeBoard = isOnline && onlineState ? onlineState.board : board;
  const activeCurrent = isOnline && onlineState ? onlineState.current : current;
  const activeWinner = isOnline && onlineState ? onlineState.winner : winner;
  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const drop = useCallback(
    (col: number) => {
      if (isOnline) {
        if (!online.isMyTurn || activePhase !== "playing") return;
        void online.handleMove({ type: "drop", col });
        return;
      }
      if (localPhase !== "playing") return;
      const next = dropGravityFour(board, col, current);
      if (!next) return;
      setBoard(next);
      const won = gravityFourWinner(next);
      if (won !== null) {
        setWinner(won);
        setLocalPhase("game-over");
        return;
      }
      if (gravityFourBoardFull(next)) {
        setWinner("draw");
        setLocalPhase("game-over");
        return;
      }
      setCurrent(current === 0 ? 1 : 0);
    },
    [isOnline, online, activePhase, localPhase, board, current]
  );

  const winners = useMemo(() => {
    if (activePhase !== "game-over" || activeWinner === null) return null;
    if (activeWinner === "draw") return [0, 1];
    return [activeWinner];
  }, [activePhase, activeWinner]);

  const legal = useMemo(
    () => (activePhase === "playing" ? gfLegalColumns(activeBoard) : []),
    [activePhase, activeBoard]
  );

  const lastPlaced = useLastPlaced(activeBoard, isEmptyCell);
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const ghostRow = hoverCol === null ? null : gfDropRow(activeBoard, hoverCol);
  const roomPlayers = isOnline ? online.players : [];

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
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
        title="重力四目"
        description="7列×6段の盤に、列を選んで石を落とします。縦・横・斜めで4つ以上並べた方が勝ちです。"
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) => (
          <LocalCpuSetupExtra
            kind={kind}
            difficulty={cpuDifficulty}
            onDifficultyChange={setCpuDifficulty}
            humanSeat={humanSeat}
            onHumanSeatChange={setHumanSeat}
            />
        )}
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
      />
    );
  }

  const isGameOver = activePhase === "game-over" && winners !== null;
  const canInteract =
    (isOnline ? online.isMyTurn : humanTurn) && !isGameOver && !cpuThinking;
  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && winners && (
        <ResultPanel
          variant="inline"
          winners={winners}
          draw={activeWinner === "draw"}
          winnersLabel={
            isOnline ? formatWinnersWithNames(roomPlayers, winners) : undefined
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
          details={
            <p className="text-fg-muted">
              {activeWinner === "draw"
                ? "盤が埋まり、4つ並びはありませんでした。"
                : `${getSeatDisplayName(roomPlayers, Number(activeWinner))} が4つ以上並べました。`}
            </p>
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          playerIndex={activeCurrent}
          playerLabel={localCpuTurnLabel(matchKind, activeCurrent, humanSeat,
            formatSeatLabel(roomPlayers, activeCurrent)
          )}
          action={
            cpuThinking
              ? "CPUの手番…"
              : isOnline && !online.isMyTurn
                ? "相手の手番です"
                : "列をタップして石を落とす"
          }
        />
      )}

      <div className="mx-auto max-w-md">
        <div className="mb-1.5 grid grid-cols-7 gap-1 px-2 sm:px-2.5">
          {Array.from({ length: GF_COLS }, (_, col) => {
            const can = canInteract && legal.includes(col);
            return (
              <button
                key={col}
                type="button"
                disabled={!can}
                onClick={() => drop(col)}
                onMouseEnter={() => setHoverCol(col)}
                onMouseLeave={() => setHoverCol(null)}
                onFocus={() => setHoverCol(col)}
                onBlur={() => setHoverCol(null)}
                className={`flex min-h-10 items-center justify-center rounded-lg text-fg-subtle ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} enabled:hover:bg-white/10 enabled:hover:text-white disabled:cursor-default disabled:opacity-40 ${
                  can && hoverCol === col ? "bg-white/10 text-white" : ""
                }`}
                aria-label={`${col + 1}列目に落とす`}
              >
                {can ? (
                  <span
                    className={`h-5 w-5 rounded-full transition-opacity motion-reduce:transition-none ${playerPieceClasses(activeCurrent)} ${
                      hoverCol === col ? "opacity-100" : "opacity-35"
                    }`}
                    aria-hidden
                  />
                ) : (
                  <span aria-hidden>·</span>
                )}
              </button>
            );
          })}
        </div>

        <div
          data-board
          className={boardFrameClass("night", "grid gap-1 p-2 sm:gap-1.5 sm:p-2.5")}
          style={{ gridTemplateColumns: `repeat(${GF_COLS}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: GF_ROWS }, (_, row) =>
            Array.from({ length: GF_COLS }, (_, col) => {
              const index = gfIndex(row, col);
              const cell = activeBoard[index];
              const isLast = lastPlaced.has(index);
              const showGhost =
                cell === null && canInteract && hoverCol === col && ghostRow === row;
              return (
                <div
                  key={`${row}-${col}`}
                  className={`relative flex aspect-square min-h-9 items-center justify-center overflow-hidden rounded-full bg-indigo-950/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.55)] sm:min-h-11 ${
                    hoverCol === col && canInteract ? "bg-indigo-900/80" : ""
                  }`}
                  aria-label={
                    cell === 0
                      ? `プレイヤー1の石${isLast ? "（直前の一手）" : ""}`
                      : cell === 1
                        ? `プレイヤー2の石${isLast ? "（直前の一手）" : ""}`
                        : "空き"
                  }
                >
                  {cell === null ? (
                    showGhost ? (
                      <span
                        className={`h-[80%] w-[80%] rounded-full opacity-40 ${playerPieceClasses(activeCurrent)}`}
                        aria-hidden
                      />
                    ) : null
                  ) : (
                    <span
                      className={`relative h-[80%] w-[80%] rounded-full ${playerPieceClasses(cell)} ${
                        isLast ? "animate-drop-in ring-2 ring-white/80 motion-reduce:animate-none" : ""
                      }`}
                      style={isLast ? ({ "--drop-rows": row + 1 } as CSSProperties) : undefined}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

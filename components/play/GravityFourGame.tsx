"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useEnglish } from "@/hooks/useEnglish";
import { englishLabel } from "@/lib/i18n/play";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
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
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  GRAVITY_FOUR_FX_CSS,
  GravityFourWinLine,
  findGravityFourLine,
  gfFallMs,
  useBoardJolt,
} from "@/components/play/gravity-four/gravity-four-fx";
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
import {
  localSeatLabel,
  playSeatLabel,
  playWinnersLabel,
} from "@/lib/local-seat-label";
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
import { playSfx, useCellsSfx } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyCell = (cell: Board[number]) => cell === null;

export function GravityFourGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("gravity-four");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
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
    humanSeatPreference,
    setHumanSeatPreference,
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
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setCurrent(starter);
      setWinner(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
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
  // 列を落ちる音と、着地の「コトン」（落下時間に合わせる）
  useCellsSfx(activeBoard, isEmptyCell, ({ placed }) => {
    if (placed.length !== 1) return;
    playSfx("slide", { volume: 0.6 });
    playSfx("stone-place", { delayMs: gfFallMs(Math.floor(placed[0]! / GF_COLS)) });
  });
  const landedIndex = lastPlaced.size === 1 ? [...lastPlaced][0]! : null;
  const landedFallMs =
    landedIndex === null ? 0 : gfFallMs(Math.floor(landedIndex / GF_COLS));
  const boardRef = useRef<HTMLDivElement>(null);
  // 石が着地する瞬間（落下の 68% 地点）に盤を揺らす
  useBoardJolt(boardRef, landedIndex, Math.round(landedFallMs * 0.68));
  const winLine = useMemo(
    () =>
      activeWinner === 0 || activeWinner === 1
        ? findGravityFourLine(activeBoard, activeWinner)
        : null,
    [activeBoard, activeWinner]
  );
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
        title={en ? "Gravity Four" : "重力四目"}
        description={en ? "Pick a column on the 7 × 6 board and drop a disc. Line up four or more across, down or diagonally to win." : "7列×6段の盤に、列を選んで石を落とします。縦・横・斜めで4つ以上並べた方が勝ちです。"}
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
      <style>{GRAVITY_FOUR_FX_CSS}</style>
      {isGameOver && winners && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          draw={activeWinner === "draw"}
          winnersLabel={playWinnersLabel(isOnline, roomPlayers, winners)}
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
                ? (en ? "The board filled up with no four in a row." : "どちらも4つ並べられないまま盤が埋まりました。")
                : en
                  ? `${(isOnline ? getSeatDisplayName(roomPlayers, Number(activeWinner)) : englishLabel(playSeatLabel(false, roomPlayers, Number(activeWinner))))} lined up four.`
                  : `${getSeatDisplayName(roomPlayers, Number(activeWinner))} が4つ以上並べました。`}
            </p>
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={activeCurrent}
          playerLabel={localCpuTurnLabel(matchKind, activeCurrent, humanSeat,
          playSeatLabel(isOnline, roomPlayers, activeCurrent)
        )}
          action={
            cpuThinking
              ? (en ? "CPU thinking…" : "CPUの手番…")
              : isOnline && !online.isMyTurn
                ? (en ? "Waiting for opponent" : "相手の手番です")
                : (en ? "Tap a column to drop a disc" : "列をタップして石を落とす")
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
                aria-label={en ? `Drop in column ${col + 1}` : `${col + 1}列目に落とす`}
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
          ref={boardRef}
          data-board
          className={boardFrameClass("night", "grid gap-1 p-2 sm:gap-1.5 sm:p-2.5")}
          style={{ gridTemplateColumns: `repeat(${GF_COLS}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: GF_ROWS }, (_, row) =>
            Array.from({ length: GF_COLS }, (_, col) => {
              const index = gfIndex(row, col);
              const cell = activeBoard[index];
              const isLast = lastPlaced.has(index);
              const winOrder = winLine ? winLine.indexOf(index) : -1;
              const showGhost =
                cell === null && canInteract && hoverCol === col && ghostRow === row;
              return (
                <div
                  key={`${row}-${col}`}
                  data-cell={index}
                  className={`relative flex aspect-square min-h-9 items-center justify-center rounded-full ${
                    isLast || winOrder >= 0 ? "z-10 overflow-visible" : "overflow-hidden"
                  } bg-indigo-950/80 shadow-[inset_0_3px_6px_rgba(0,0,0,0.55)] sm:min-h-11 ${
                    hoverCol === col && canInteract ? "bg-indigo-900/80" : ""
                  }`}
                  aria-label={
                    en
                      ? cell === 0 || cell === 1
                        ? `${englishLabel(localSeatLabel(cell))} disc${isLast ? ", last move" : ""}`
                        : "Empty"
                      : cell === 0
                      ? `${localSeatLabel(0)}の石${isLast ? "（直前の一手）" : ""}`
                      : cell === 1
                        ? `${localSeatLabel(1)}の石${isLast ? "（直前の一手）" : ""}`
                        : "空き"
                  }
                >
                  {cell === null ? (
                    showGhost ? (
                      <span
                        className={`gf-ghost h-[80%] w-[80%] rounded-full ring-2 ring-white/60 ${playerPieceClasses(activeCurrent)}`}
                        aria-hidden
                      />
                    ) : null
                  ) : (
                    <>
                      <span
                        className={`relative h-[80%] w-[80%] rounded-full ${playerPieceClasses(cell)} ${
                          isLast ? "gf-fall ring-2 ring-white/80" : ""
                        }`}
                        style={
                          isLast
                            ? ({
                                "--drop-rows": row + 1,
                                animationDuration: `${landedFallMs}ms`,
                              } as CSSProperties)
                            : undefined
                        }
                      />
                      {isLast ? (
                        <span
                          className="gf-impact pointer-events-none absolute h-[80%] w-[80%] rounded-full border-2 border-white/80"
                          style={{ animationDelay: `${Math.round(landedFallMs * 0.66)}ms` }}
                          aria-hidden
                        />
                      ) : null}
                      {winOrder >= 0 ? (
                        <span
                          className="gf-win pointer-events-none absolute h-[80%] w-[80%] rounded-full ring-2 ring-white/90"
                          style={{ animationDelay: `${landedFallMs + winOrder * 90}ms` }}
                          aria-hidden
                        />
                      ) : null}
                    </>
                  )}
                </div>
              );
            })
          )}
          {winLine && (activeWinner === 0 || activeWinner === 1) ? (
            <GravityFourWinLine
              boardRef={boardRef}
              line={winLine}
              player={activeWinner}
              delayMs={landedFallMs + 120}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

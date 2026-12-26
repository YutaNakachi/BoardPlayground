"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  PIECE_IN_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  GOMOKU_FX_CSS,
  GomokuWinLine,
  findGomokuLine,
} from "@/components/play/gomoku/gomoku-fx";
import { playerPieceClasses } from "@/lib/player-colors";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { GomokuState } from "@/lib/online/moves";
import {
  formatSeatLabel,
  formatWinnersWithNames,
  getSeatDisplayName,
} from "@/lib/online/player-labels";
import { playSeatLabel, playWinnersLabel } from "@/lib/local-seat-label";
import type { PlayMode } from "@/lib/online/types";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { chooseGomokuMove } from "@/lib/play/ai/gomoku";
import {
  emptyGomokuBoard,
  GOMOKU_SIZE,
  gomokuBoardFull,
  gomokuWinner,
  type Board,
  type Player,
} from "@/lib/play/gomoku";
import { playSfx, useCellsSfx } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyCell = (cell: Board[number]) => cell === null;

export function GomokuGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("gomoku");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [board, setBoard] = useState<Board>(emptyGomokuBoard);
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
      setBoard(emptyGomokuBoard());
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

  const applyCpuPlace = useCallback(
    (snapshot: { board: Board; current: Player }, index: number) => {
      if (localPhase !== "playing" || snapshot.board[index] !== null) return;
      const next = snapshot.board.map((cell, i) =>
        i === index ? snapshot.current : cell
      );
      setBoard(next);
      const won = gomokuWinner(next);
      if (won !== null) {
        setWinner(won);
        setLocalPhase("game-over");
        return;
      }
      if (gomokuBoardFull(next)) {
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
      chooseGomokuMove(snapshot.board, snapshot.current, difficulty, cpuSeat),
    applyMove: applyCpuPlace,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as GomokuState | null;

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

  const place = useCallback(
    (index: number) => {
      if (isOnline) {
        if (!online.isMyTurn || activePhase !== "playing") return;
        void online.handleMove({ type: "place", index });
        return;
      }
      if (localPhase !== "playing" || board[index] !== null) return;
      const next = board.map((cell, i) => (i === index ? current : cell));
      setBoard(next);
      const won = gomokuWinner(next);
      if (won !== null) {
        setWinner(won);
        setLocalPhase("game-over");
        return;
      }
      if (gomokuBoardFull(next)) {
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

  const lastPlaced = useLastPlaced(activeBoard, isEmptyCell);
  useCellsSfx(activeBoard, isEmptyCell, ({ placed }) => {
    if (placed.length > 0) playSfx("stone-place");
  });
  const winLine = useMemo(
    () =>
      activeWinner === 0 || activeWinner === 1
        ? findGomokuLine(activeBoard, activeWinner)
        : null,
    [activeBoard, activeWinner]
  );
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
    const playOptions = en
      ? onlineEnabled
        ? "Play the CPU alone, or a friend on this device or online. "
        : "Play the CPU alone, or a friend on this device. "
      : onlineEnabled
      ? "1人ならCPU対戦、友だちとは同じ画面やオンラインで対戦できます。"
      : "1人ならCPU対戦、友だちとは同じ画面で対戦できます。";
    return (
      <OnlineSetupPanel
        title={en ? "Gomoku" : "五目並べ"}
        description={en ? `${playOptions}On a 13 × 13 board, be the first to line up five or more stones across, down or diagonally. No moves are forbidden.` : `${playOptions}13×13の盤で、縦・横・斜めのどれかに石を5つ以上並べた方の勝ちです。禁じ手はありません。`}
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
      <style>{GOMOKU_FX_CSS}</style>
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
                ? (en ? "The board filled up with no five in a row." : "どちらも5つ並べられないまま盤が埋まりました。")
                : en
                  ? `${(isOnline ? getSeatDisplayName(roomPlayers, Number(activeWinner)) : englishLabel(playSeatLabel(false, roomPlayers, Number(activeWinner))))} got five in a row.`
                  : `${getSeatDisplayName(roomPlayers, Number(activeWinner))} が5つ並べました。`}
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
              : undefined
        }
      />
      )}

      <div className="-mx-4 overflow-x-auto px-4 py-1">
        <div
          data-board
          className={boardFrameClass("wood", "min-w-[22rem] max-w-xl p-1.5 sm:p-2.5")}
        >
          <div className="relative">
          <div
            className="grid overflow-hidden rounded-md border-l border-t border-board-line"
            style={{ gridTemplateColumns: `repeat(${GOMOKU_SIZE}, minmax(0, 1fr))` }}
          >
            {activeBoard.map((cell, index) => {
              const canPlace = canInteract && cell === null;
              const isLast = lastPlaced.has(index);
              const winOrder = winLine ? winLine.indexOf(index) : -1;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={!canPlace}
                  onClick={() => place(index)}
                  className={`group relative flex aspect-square items-center justify-center border-b border-r border-board-line bg-clip-padding bg-gradient-to-br from-board-maple to-board-maple-dark ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${
                    canPlace ? "hover:from-board-maple-hi hover:to-board-maple-hi-dark" : ""
                  }`}
                  aria-label={
                    en
                      ? cell === 0
                        ? `Black stone${isLast ? ", last move" : ""}`
                        : cell === 1
                          ? `White stone${isLast ? ", last move" : ""}`
                          : `Empty point ${index + 1}`
                      : cell === 0
                      ? `黒石${isLast ? "（直前の一手）" : ""}`
                      : cell === 1
                        ? `白石${isLast ? "（直前の一手）" : ""}`
                        : `空マス ${index + 1}`
                  }
                >
                  {cell === null ? (
                    canPlace ? (
                      <span
                        className={`pointer-events-none h-[72%] w-[72%] rounded-full opacity-0 transition-opacity group-hover:opacity-45 motion-reduce:transition-none ${playerPieceClasses(activeCurrent)}`}
                        aria-hidden
                      />
                    ) : null
                  ) : (
                    <>
                      {isLast ? (
                        <>
                          {/* 置いた瞬間の「トン」という波紋（隣のマスまで広がる） */}
                          <span
                            className="gm-tap pointer-events-none absolute z-10 h-[78%] w-[78%] rounded-full border-2 border-amber-950/50"
                            aria-hidden
                          />
                          <span
                            className="gm-tap-2 pointer-events-none absolute z-10 h-[78%] w-[78%] rounded-full border-2 border-white/70"
                            aria-hidden
                          />
                        </>
                      ) : null}
                      <span
                        className={`relative h-[78%] w-[78%] rounded-full ${
                          winOrder >= 0
                            ? "gm-win-stone shadow-[0_0_12px_3px_rgba(255,247,237,0.55)]"
                            : isLast
                              ? "gm-land"
                              : PIECE_IN_CLASS
                        } ${playerPieceClasses(cell)} ${
                          isLast ? "ring-2 ring-amber-200 ring-offset-1 ring-offset-board-maple-dark" : ""
                        }`}
                        style={
                          winOrder >= 0
                            ? { animationDelay: `${320 + winOrder * 90}ms` }
                            : undefined
                        }
                      />
                    </>
                  )}
                </button>
              );
            })}
          </div>
          {winLine && activeWinner !== null && activeWinner !== "draw" ? (
            <GomokuWinLine line={winLine} player={activeWinner} />
          ) : null}
          </div>
        </div>
      </div>

    </div>
  );
}

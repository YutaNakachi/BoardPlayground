"use client";

import { useEnglish } from "@/hooks/useEnglish";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  LAST_MOVE_RING_CLASS,
  LEGAL_CELL_RING_CLASS,
  LEGAL_DOT_CLASS,
  PIECE_TRANSITION_CLASS,
  PLAY_STACK_CLASS,
  SELECTED_RING_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  CheckersFxLayer,
  isCheckersSlideTarget,
  useCheckersFx,
} from "@/components/play/checkers/CheckersFx";
import { playerPieceClasses } from "@/lib/player-colors";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { CheckersState } from "@/lib/online/moves";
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
import { chooseCheckersMove } from "@/lib/play/ai/checkers";
import {
  applyCheckersMove,
  checkersMoves,
  checkersPieceCount,
  initialCheckersBoard,
  isDarkSquare,
  type Board,
  type CheckersMove,
  type Player,
} from "@/lib/play/checkers";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyCell = (cell: number | null) => cell === null;

export function CheckersGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("checkers");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [board, setBoard] = useState<Board>(initialCheckersBoard);
  const [current, setCurrent] = useState<Player>(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [lockFrom, setLockFrom] = useState<number | null>(null);
  const [localSelected, setLocalSelected] = useState<number | null>(null);
  const [winner, setWinner] = useState<Player | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const localSnapshotRef = useStateRef({ board, current, lockFrom });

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
      setBoard(initialCheckersBoard());
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setCurrent(starter);
      setSelected(null);
      setLocalSelected(null);
      setLockFrom(null);
      setWinner(null);
      setNotice(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
  );

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as CheckersState | null;

  const activeBoard = isOnline && onlineState ? onlineState.board : board;
  const activeCurrent = isOnline && onlineState ? onlineState.current : current;
  const activeLockFrom = isOnline && onlineState ? onlineState.lockFrom : lockFrom;
  const activeWinner = isOnline && onlineState ? onlineState.winner : winner;
  const activeNotice = isOnline && onlineState ? onlineState.notice : notice;
  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const activeSelected = isOnline
    ? onlineState?.lockFrom ?? selected
    : lockFrom ?? localSelected;

  const moves = useMemo(
    () =>
      activePhase === "playing"
        ? checkersMoves(activeBoard, activeCurrent, activeLockFrom)
        : [],
    [activePhase, activeBoard, activeCurrent, activeLockFrom]
  );

  const jumpFrom = activeLockFrom ?? activeSelected;

  const destinations = useMemo(() => {
    if (jumpFrom == null) return [];
    return moves.filter((m) => m.from === jumpFrom);
  }, [moves, jumpFrom]);

  const mustCapture = moves.some((m) => m.capture != null);

  const finishIfNeeded = useCallback(
    (nextBoard: Board, nextPlayer: Player) => {
      if (
        checkersPieceCount(nextBoard, nextPlayer) === 0 ||
        checkersMoves(nextBoard, nextPlayer).length === 0
      ) {
        setWinner(nextPlayer === 0 ? 1 : 0);
        setLocalPhase("game-over");
        return true;
      }
      return false;
    },
    []
  );

  const applyLocal = useCallback(
    (move: CheckersMove) => {
      const { board: nextBoard, continueFrom } = applyCheckersMove(board, move);
      setBoard(nextBoard);
      if (continueFrom != null) {
        setLockFrom(continueFrom);
        setLocalSelected(continueFrom);
        setNotice("同じ駒でジャンプを続けてください");
        return;
      }
      const nextPlayer: Player = current === 0 ? 1 : 0;
      setLockFrom(null);
      setLocalSelected(null);
      setNotice(null);
      if (!finishIfNeeded(nextBoard, nextPlayer)) {
        setCurrent(nextPlayer);
      }
    },
    [board, current, finishIfNeeded]
  );

  const applyCpuCheckers = useCallback(
    (
      snapshot: { board: Board; current: Player; lockFrom: number | null },
      move: CheckersMove
    ) => {
      if (localPhase !== "playing") return;
      const { board: nextBoard, continueFrom } = applyCheckersMove(
        snapshot.board,
        move
      );
      setBoard(nextBoard);
      if (continueFrom != null) {
        setLockFrom(continueFrom);
        setLocalSelected(continueFrom);
        setNotice("同じ駒でジャンプを続けてください");
        return;
      }
      const nextPlayer: Player = snapshot.current === 0 ? 1 : 0;
      setLockFrom(null);
      setLocalSelected(null);
      setNotice(null);
      if (!finishIfNeeded(nextBoard, nextPlayer)) {
        setCurrent(nextPlayer);
      }
    },
    [localPhase, finishIfNeeded]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state: { board, current, lockFrom },
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseCheckersMove(
        snapshot.board,
        snapshot.current,
        snapshot.lockFrom,
        difficulty,
        cpuSeat
      ),
    applyMove: applyCpuCheckers,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const onSquare = useCallback(
    (index: number) => {
      if (activePhase !== "playing") return;
      if (isOnline && !online.isMyTurn) return;
      if (!isOnline && (!humanTurn || cpuThinking)) return;

      const dest = destinations.find((m) => m.to === index);
      if (dest) {
        if (isOnline) {
          void online.handleMove({ type: "checkers", move: dest });
          setSelected(null);
        } else {
          applyLocal(dest);
        }
        return;
      }
      if (activeLockFrom != null) return;
      const piece = activeBoard[index];
      if (!piece || piece.player !== activeCurrent) {
        if (isOnline) setSelected(null);
        else setLocalSelected(null);
        return;
      }
      if (!moves.some((m) => m.from === index)) return;
      if (isOnline) setSelected(index);
      else setLocalSelected(index);
    },
    [
      activePhase,
      isOnline,
      online,
      destinations,
      activeLockFrom,
      activeBoard,
      activeCurrent,
      moves,
      applyLocal,
      humanTurn,
      cpuThinking,
    ]
  );

  const ownerCells = useMemo(
    () => activeBoard.map((piece) => (piece ? piece.player : null)),
    [activeBoard]
  );
  const lastPlaced = useLastPlaced(ownerCells, isEmptyCell);
  const { fx, finale } = useCheckersFx(
    activeBoard,
    activePhase === "game-over" ? activeWinner : null
  );
  // 駒を置く・跳び越えて取る音。成ってキングになったらきらめき
  const sfxCells = useMemo(
    () => activeBoard.map((p) => (p ? `${p.player}${p.king ? "k" : ""}` : null)),
    [activeBoard]
  );
  const sfxLandMs = fx?.slide ? (fx.slide.jump ? 380 : 240) : 0;
  usePieceMoveSfx(sfxCells, { place: "wood-place", landDelayMs: sfxLandMs });
  useSfxOnChange(fx?.id ?? null, () => {
    if (fx?.crown != null) playSfx("sparkle", { delayMs: sfxLandMs + 120 });
  });
  const roomPlayers = isOnline ? online.players : [];

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelected(null);
    setLocalSelected(null);
    setLockFrom(null);
    setNotice(null);
    setWinner(null);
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
        title={en ? "Checkers" : "チェッカー"}
        description={en ? "Move diagonally on dark squares. Jump over opposing pieces to capture them. If you can jump, you must." : "黒マスだけを使います。斜めに進み、隣の相手を飛び越えて取ります。取れるときは必ず取ってください。"}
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
  const winners = isGameOver ? [activeWinner] : null;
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
          details={
            <p className="text-fg-muted">
              {en ? "The opponent has no pieces or no legal moves left." : "相手の駒がすべてなくなったか、相手がどの駒も動かせなくなりました。"}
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
              : activeLockFrom != null
                ? (en ? "Keep jumping" : "続けてジャンプ")
                : mustCapture
                  ? (en ? "Capture required" : "必ずジャンプ")
                  : undefined
        }
        notice={en && activeNotice ? "Continue jumping with the same piece." : activeNotice ?? undefined}
      />
      )}

      <div data-board className={boardFrameClass("wood", "max-w-md p-1.5 sm:p-2.5")}>
      <div className="relative">
      <div className="grid grid-cols-8 overflow-hidden rounded-md ring-1 ring-black/40">
        {activeBoard.map((piece, index) => {
          const dark = isDarkSquare(index);
          const isDest = destinations.some((m) => m.to === index);
          const isFrom = jumpFrom === index;
          const isLast = lastPlaced.has(index);
          const sliding = isCheckersSlideTarget(fx, index);
          return (
            <button
              key={index}
              type="button"
              onClick={() => onSquare(index)}
              className={`relative flex aspect-square min-h-9 items-center justify-center sm:min-h-11 ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${
                dark
                  ? "bg-gradient-to-br from-emerald-900 to-emerald-950"
                  : "bg-gradient-to-br from-amber-100/90 to-amber-200/80"
              } ${isFrom ? SELECTED_RING_CLASS : ""} ${
                isDest ? `${LEGAL_CELL_RING_CLASS} hover:bg-emerald-800` : ""
              } ${isLast && !isFrom && !isDest ? LAST_MOVE_RING_CLASS : ""}`}
              aria-label={
                piece
                  ? (en ? `${isOnline ? getSeatDisplayName(roomPlayers, piece.player) : `Player ${piece.player + 1}`}${piece.king ? " king" : " piece"}${isLast ? ", last move" : ""}` : `${getSeatDisplayName(roomPlayers, piece.player)}${piece.king ? " キング" : ""}${isLast ? "（直前の一手）" : ""}`)
                  : isDest
                    ? (en ? "Legal destination" : "移動先")
                    : dark
                      ? (en ? "Dark square" : "黒マス")
                      : (en ? "Light square" : "白マス")
              }
            >
              {piece ? (
                <span
                  className={`flex h-[74%] w-[74%] items-center justify-center rounded-full ${PIECE_TRANSITION_CLASS} ${sliding ? "opacity-0" : ""} ${isFrom ? "-translate-y-0.5 scale-110" : ""} ${playerPieceClasses(piece.player)}`}
                >
                  {piece.king ? (
                    <span className="flex size-full items-center justify-center" aria-hidden>
                      <span
                        className="select-none text-[1.45rem] leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] -translate-y-px sm:text-[1.8rem]"
                      >
                        👑
                      </span>
                    </span>
                  ) : null}
                </span>
              ) : isDest ? (
                <span className={`${LEGAL_DOT_CLASS} h-[26%] w-[26%] bg-lime-200/90`} />
              ) : null}
            </button>
          );
        })}
      </div>
      <CheckersFxLayer fx={fx} finale={finale} />
      </div>
      </div>

    </div>
  );
}

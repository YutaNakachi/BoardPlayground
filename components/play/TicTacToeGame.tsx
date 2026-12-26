"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
  PlaySetupSection,
  PlaySetupStack,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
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
  TTT_FX_CSS,
  TttMark,
  TttWinLine,
  findTttLine,
  useTttVanish,
} from "@/components/play/tic-tac-toe/tic-tac-toe-fx";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { useOnlineTttMode } from "@/hooks/useOnlineTttMode";
import type { TttState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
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
import { chooseTttMove } from "@/lib/play/ai/tic-tac-toe";
import {
  applyTttPlace,
  emptyTttBoard,
  emptyTttHistories,
  TTT_SIZE,
  tttBoardFull,
  tttRotatingOldest,
  tttWinner,
  type Board,
  type Player,
  type TttHistories,
  type TttMode,
} from "@/lib/play/tic-tac-toe";
import { playSfx, useCellsSfx } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyCell = (cell: Board[number]) => cell === null;

const TTT_MODE_OPTIONS: { value: TttMode; label: string; description: string; labelEn: string; descriptionEn: string }[] = [
  {
    value: "classic",
    labelEn: "Classic",
    descriptionEn: "Place marks on empty squares. Three in a row wins. A full board is a draw.",
    label: "通常",
    description: "空きマスに置き、3つ並べたら勝ち。盤が埋まれば引き分け。",
  },
  {
    value: "rotating",
    labelEn: "Rotating",
    descriptionEn: "You keep at most three marks on the board. Your fourth mark removes your oldest one. No draws.",
    label: "ローテ",
    description:
      "自分のマークは盤上に3つまでです。4つ目を置くと自分の一番古いマークが消えます。引き分けはありません。",
  },
];

function modeSetupExtra(
  gameMode: TttMode,
  onGameModeChange: (mode: TttMode) => void,
  readOnly = false,
  en = false
) {
  const selected = TTT_MODE_OPTIONS.find((o) => o.value === gameMode)!;
  return (
    <PlaySetupSection label={en ? "Rules" : "ルール"} hint={en ? selected.descriptionEn : selected.description}>
      {readOnly ? (
        <p className="text-center text-sm font-medium text-white">{en ? selected.labelEn : selected.label}</p>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          {TTT_MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onGameModeChange(option.value)}
              className={`min-w-20 px-4 py-2 ${setupPillClass(gameMode === option.value)}`}
            >
              {en ? option.labelEn : option.label}
            </button>
          ))}
        </div>
      )}
    </PlaySetupSection>
  );
}

export function TicTacToeGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("tic-tac-toe");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const { mode: onlineTttMode, onModeChange: onOnlineTttModeChange } =
    useOnlineTttMode(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [gameMode, setGameMode] = useState<TttMode>("classic");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [board, setBoard] = useState<Board>(emptyTttBoard);
  const [histories, setHistories] = useState<TttHistories>(emptyTttHistories);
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

  const localSnapshotRef = useStateRef({
    board,
    histories,
    current,
    mode: gameMode,
  });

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
      setBoard(emptyTttBoard());
      setHistories(emptyTttHistories());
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

  const applyCpuTtt = useCallback(
    (
      snapshot: {
        board: Board;
        histories: TttHistories;
        current: Player;
        mode: TttMode;
      },
      index: number
    ) => {
      if (localPhase !== "playing") return;
      const result = applyTttPlace(
        snapshot.board,
        snapshot.histories,
        index,
        snapshot.current,
        snapshot.mode
      );
      if (!result) return;
      const { board: next, histories: nextHistories } = result;
      setBoard(next);
      setHistories(nextHistories);
      const won = tttWinner(next);
      if (won !== null) {
        setWinner(won);
        setLocalPhase("game-over");
        return;
      }
      if (snapshot.mode === "classic" && tttBoardFull(next)) {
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
    state: { board, histories, current, mode: gameMode },
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) => chooseTttMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuTtt,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as TttState | null;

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
      if (localPhase !== "playing") return;
      const result = applyTttPlace(board, histories, index, current, gameMode);
      if (!result) return;
      const { board: next, histories: nextHistories } = result;
      setBoard(next);
      setHistories(nextHistories);
      const won = tttWinner(next);
      if (won !== null) {
        setWinner(won);
        setLocalPhase("game-over");
        return;
      }
      if (gameMode === "classic" && tttBoardFull(next)) {
        setWinner("draw");
        setLocalPhase("game-over");
        return;
      }
      setCurrent(current === 0 ? 1 : 0);
    },
    [
      isOnline,
      online,
      activePhase,
      localPhase,
      board,
      histories,
      current,
      gameMode,
    ]
  );

  const winners = useMemo(() => {
    if (activePhase !== "game-over" || activeWinner === null) return null;
    if (activeWinner === "draw") return [0, 1];
    return [activeWinner];
  }, [activePhase, activeWinner]);

  const lastPlaced = useLastPlaced(activeBoard, isEmptyCell);
  const vanish = useTttVanish(activeBoard);
  // 書く音（○×）と、消えるルールで古い印が消える音
  useCellsSfx(activeBoard, isEmptyCell, ({ placed, emptied }) => {
    if (placed.length > 0) playSfx("line-draw");
    if (emptied.length > 0) playSfx("crumble", { volume: 0.6 });
  });
  const gridRef = useRef<HTMLDivElement>(null);
  const winLine = useMemo(
    () =>
      activeWinner === 0 || activeWinner === 1
        ? findTttLine(activeBoard, activeWinner)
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

  const ruleExtra = modeSetupExtra(gameMode, setGameMode, false, en);
  const startParams = {
    firstPlayer,
    gameOptions: { mode: onlineTttMode },
  };

  const hostLobbyExtra = (
    <PlaySetupStack>
      {modeSetupExtra(
        onlineTttMode,
        onOnlineTttModeChange,
        !online.isHost,
        en
      )}
      <OnlineFirstPlayerPicker
        players={online.players}
        value={firstPlayer}
        onChange={online.isHost ? onFirstPlayerChange : undefined}
        readOnly={!online.isHost}
      />
    </PlaySetupStack>
  );

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart(startParams)}
        extra={hostLobbyExtra}
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title={en ? "Tic-Tac-Toe" : "三目並べ"}
        description={en ? "Take turns marking a 3 × 3 grid. Get three in a row across, down or diagonally to win." : "3×3のマスに交互に置き、縦・横・斜めで3つ並べた方が勝ちです。"}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
        extra={
          mode === "local"
            ? (kind) => (
                <PlaySetupStack>
                  {ruleExtra}
                  {kind === "pvp" ? (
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
                  )}
                </PlaySetupStack>
              )
            : undefined
        }
      />
    );
  }

  const activeGameMode =
    isOnline && onlineState
      ? onlineState.mode ?? "classic"
      : gameMode;
  const isGameOver = activePhase === "game-over" && winners !== null;
  // ローテモード：次に置くと消える自分の駒を薄く表示
  const activeHistories = isOnline && onlineState ? onlineState.histories : histories;
  const vanishingIndex =
    activeGameMode === "rotating" && activeHistories && !isGameOver
      ? tttRotatingOldest(activeHistories, activeCurrent)
      : null;
  const canInteract =
    (isOnline ? online.isMyTurn : humanTurn) && !isGameOver && !cpuThinking;
  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch(startParams),
    reset
  );

  return (
    <div className={PLAY_STACK_CLASS}>
      <style>{TTT_FX_CSS}</style>
      {isGameOver && winners && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          draw={activeWinner === "draw"}
          winnersLabel={playWinnersLabel(isOnline, roomPlayers, winners)}
          {...replayProps}
          replayExtra={isOnline && online.isHost ? hostLobbyExtra : undefined}
          details={
            <p className="text-fg-muted">
              {activeWinner === "draw"
                ? (en ? "The board filled up with no three in a row." : "どちらも3つ並べられないまま盤が埋まりました。")
                : en
                  ? `${isOnline ? getSeatDisplayName(roomPlayers, Number(activeWinner)) : englishLabel(playSeatLabel(false, roomPlayers, Number(activeWinner)))} got three in a row.`
                  : `${getSeatDisplayName(roomPlayers, Number(activeWinner))} が3つ並べました。`}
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
                : activeGameMode === "rotating"
                  ? (en ? "Rotating mode" : "ローテモード")
                  : undefined
          }
        />
      )}

      <div
        data-board
        className={boardFrameClass("slate", "max-w-xs p-2 sm:p-2.5")}
      >
        <div
          ref={gridRef}
          className="relative grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${TTT_SIZE}, minmax(0, 1fr))` }}
        >
          {activeBoard.map((cell, index) => {
            const canPlace = canInteract && cell === null;
            const isLast = lastPlaced.has(index);
            const fading = cell !== null && cell === activeCurrent && index === vanishingIndex;
            const winOrder = winLine ? winLine.indexOf(index) : -1;
            return (
              <button
                key={index}
                data-cell={index}
                type="button"
                disabled={!canPlace}
                onClick={() => place(index)}
                className={`group relative flex aspect-square min-h-20 items-center justify-center rounded-xl bg-surface-base/80 text-5xl font-bold leading-none shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)] ring-1 ring-white/5 disabled:cursor-default sm:min-h-24 sm:text-6xl ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${
                  canPlace ? "hover:bg-surface-overlay" : ""
                } ${isLast ? "ring-2 ring-amber-200/60" : ""} ${
                  cell === null ? "text-white" : getPlayerTurnStyle(cell).label
                }`}
                aria-label={
                  en
                    ? cell === 0
                      ? `X${fading ? ", removed next" : ""}`
                      : cell === 1
                        ? `O${fading ? ", removed next" : ""}`
                        : `Empty square ${index + 1}`
                    : cell === 0
                    ? `×${fading ? "（次に消える）" : ""}`
                    : cell === 1
                      ? `○${fading ? "（次に消える）" : ""}`
                      : `空マス ${index + 1}`
                }
              >
                {cell === null ? (
                  <>
                    {vanish && vanish.index === index ? (
                      // ローテモードで消えた印：薄く縮みながら消える
                      <span
                        key={`vanish-${vanish.seq}`}
                        className={`ttt-vanish pointer-events-none absolute inset-0 flex items-center justify-center ${getPlayerTurnStyle(vanish.player).label}`}
                        aria-hidden
                      >
                        <TttMark player={vanish.player} />
                      </span>
                    ) : null}
                    {canPlace ? (
                      <span
                        className={`pointer-events-none flex h-full w-full items-center justify-center opacity-0 transition-opacity group-hover:opacity-30 motion-reduce:transition-none ${getPlayerTurnStyle(activeCurrent).label}`}
                        aria-hidden
                      >
                        <TttMark player={activeCurrent} />
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span
                    key={`${index}-${cell}`}
                    className={`flex h-full w-full items-center justify-center drop-shadow-[0_0_10px_currentColor] ${
                      winOrder >= 0
                        ? "ttt-win-cell"
                        : fading
                          ? "ttt-fading"
                          : isLast
                            ? ""
                            : PIECE_IN_CLASS
                    }`}
                    style={
                      winOrder >= 0
                        ? { animationDelay: `${280 + winOrder * 120}ms` }
                        : undefined
                    }
                    aria-hidden
                  >
                    <TttMark player={cell} draw={isLast} />
                  </span>
                )}
              </button>
            );
          })}
          {winLine && (activeWinner === 0 || activeWinner === 1) ? (
            <TttWinLine
              gridRef={gridRef}
              line={winLine}
              color={getPlayerTurnStyle(activeWinner).fill}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

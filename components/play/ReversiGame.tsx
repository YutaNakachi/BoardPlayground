"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { PendingJoinConnecting } from "@/components/play/shared/PendingJoinConnecting";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { playerPieceClasses } from "@/lib/player-colors";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { winnerIndices } from "@/lib/game-engine";
import type { ReversiState } from "@/lib/online/moves";
import {
  formatSeatLabel,
  formatWinnersWithNames,
  localizePlayerNotice,
} from "@/lib/online/player-labels";
import type { PlayMode } from "@/lib/online/types";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { chooseReversiMove } from "@/lib/play/ai/reversi";
import {
  initialReversiBoard,
  playReversiMove,
  reversiCounts,
  reversiLegalMoves,
  reversiNextPlayer,
  type Board,
  type Player,
} from "@/lib/play/reversi";

type LocalPhase = "setup" | "playing" | "game-over";

export function ReversiGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("reversi");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [board, setBoard] = useState<Board>(initialReversiBoard);
  const [current, setCurrent] = useState<Player>(0);
  const [passNotice, setPassNotice] = useState<string | null>(null);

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
      setBoard(initialReversiBoard());
      setCurrent(0);
      setPassNotice(null);
      setLocalPhase("playing");
    },
    [recordLocalPlay, prepareLocalStart]
  );

  const applyCpuReversi = useCallback(
    (snapshot: { board: Board; current: Player }, index: number) => {
      if (localPhase !== "playing") return;
      const nextBoard = playReversiMove(snapshot.board, index, snapshot.current);
      if (!nextBoard) return;
      const nextPlayer = reversiNextPlayer(nextBoard, snapshot.current);
      setBoard(nextBoard);
      if (nextPlayer === null) {
        setLocalPhase("game-over");
        setPassNotice(null);
        return;
      }
      if (nextPlayer === snapshot.current) {
        const passer = snapshot.current === 0 ? 2 : 1;
        setPassNotice(`プレイヤー${passer}は置ける場所がないためパス`);
      } else {
        setPassNotice(null);
      }
      setCurrent(nextPlayer);
    },
    [localPhase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state: { board, current },
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseReversiMove(snapshot.board, snapshot.current, difficulty, cpuSeat),
    applyMove: applyCpuReversi,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as ReversiState | null;

  const activeBoard = isOnline && onlineState ? onlineState.board : board;
  const activeCurrent = isOnline && onlineState ? onlineState.current : current;
  const activePassNotice =
    isOnline && onlineState ? onlineState.passNotice : passNotice;
  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const legal = useMemo(
    () =>
      activePhase === "playing"
        ? reversiLegalMoves(activeBoard, activeCurrent)
        : [],
    [activePhase, activeBoard, activeCurrent]
  );

  const counts = useMemo(() => {
    if (isOnline && onlineState?.counts) return onlineState.counts;
    return reversiCounts(activeBoard);
  }, [isOnline, onlineState, activeBoard]);

  const place = useCallback(
    (index: number) => {
      if (isOnline) {
        if (!online.isMyTurn || activePhase !== "playing") return;
        void online.handleMove({ type: "place", index });
        return;
      }
      if (localPhase !== "playing") return;
      const nextBoard = playReversiMove(board, index, current);
      if (!nextBoard) return;
      const nextPlayer = reversiNextPlayer(nextBoard, current);
      setBoard(nextBoard);
      if (nextPlayer === null) {
        setLocalPhase("game-over");
        setPassNotice(null);
        return;
      }
      if (nextPlayer === current) {
        const passer = current === 0 ? 2 : 1;
        setPassNotice(`プレイヤー${passer}は置ける場所がないためパス`);
      } else {
        setPassNotice(null);
      }
      setCurrent(nextPlayer);
    },
    [isOnline, online, activePhase, localPhase, board, current]
  );

  const winners = useMemo(() => {
    if (activePhase !== "game-over") return null;
    return winnerIndices(counts);
  }, [activePhase, counts]);

  const roomPlayers = isOnline ? online.players : [];
  const displayPassNotice = localizePlayerNotice(activePassNotice, roomPlayers);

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

  if (online.completingPendingJoin) {
    return <PendingJoinConnecting />;
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="リバーシ"
        description="挟んだ相手の石を裏返します。置ける場所がないときは自動でパスします。"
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

  if (online.phase === "waiting" && online.room) {
    return (
      <OnlineSetupPanel
        title="リバーシ"
        description="挟んだ相手の石を裏返します。置ける場所がないときは自動でパスします。"
        mode="online"
        onModeChange={() => {}}
        onlineSupported={onlineEnabled}
        onCreateRoom={() => {}}
        onJoinRoom={() => {}}
        onStartLocal={() => {}}
        loading={online.loading}
        error={online.error}
        waiting={{
          code: online.room.code,
          players: online.players,
          maxPlayers: online.maxPlayers,
          isHost: online.isHost,
          onStart: () => online.handleStart({ firstPlayer }),
          canStart: online.canStart,
          extra: (
            <OnlineFirstPlayerPicker
              players={online.players}
              value={firstPlayer}
              onChange={online.isHost ? onFirstPlayerChange : undefined}
              readOnly={!online.isHost}
            />
          ),
        }}
      />
    );
  }

  const isGameOver = activePhase === "game-over" && winners !== null;
  const canInteract =
    (isOnline ? online.isMyTurn : humanTurn) && !isGameOver && !cpuThinking;
  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online.isHost,
    () => online.handleRematch({ firstPlayer }),
    reset,
    online.rematchLoading
  );

  return (
    <div className="space-y-6">
      {isGameOver && winners && (
        <ResultPanel
          variant="inline"
          winners={winners}
          draw={winners.length > 1}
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
              : undefined
        }
        notice={displayPassNotice ?? undefined}
      />
      )}

      <div className="mx-auto grid max-w-md grid-cols-8 gap-0.5 rounded-xl bg-emerald-950 p-1.5 sm:p-2">
        {activeBoard.map((cell, index) => {
          const canPlace = canInteract && legal.includes(index);
          return (
            <button
              key={index}
              type="button"
              disabled={!canPlace}
              onClick={() => place(index)}
              className={`flex aspect-square min-h-9 items-center justify-center rounded-sm bg-emerald-800/80 sm:min-h-11 ${
                canPlace ? "ring-1 ring-lime-300/70" : ""
              }`}
              aria-label={
                cell === 0
                  ? "黒"
                  : cell === 1
                    ? "白"
                    : canPlace
                      ? "置けるマス"
                      : "空マス"
              }
            >
              {cell === null ? (
                canPlace ? (
                  <span className="h-2 w-2 rounded-full bg-lime-200/80" />
                ) : null
              ) : (
                <span
                  className={`h-[70%] w-[70%] rounded-full ${playerPieceClasses(cell)}`}
                />
              )}
            </button>
          );
        })}
      </div>

    </div>
  );
}

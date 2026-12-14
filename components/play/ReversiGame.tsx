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
  LEGAL_DOT_CLASS,
  PIECE_IN_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  REVERSI_FX_CSS,
  ReversiScoreCountUp,
  useReversiFx,
} from "@/components/play/reversi/reversi-fx";
import { playerPieceClasses } from "@/lib/player-colors";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { playSfx, useSfxOnChange } from "@/hooks/useSfx";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { winnerIndices } from "@/lib/game-engine";
import type { ReversiState } from "@/lib/online/moves";
import {
  localSeatLabel,
  playPlayerNotice,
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

const isEmptyCell = (cell: Board[number]) => cell === null;

export function ReversiGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("reversi");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [board, setBoard] = useState<Board>(initialReversiBoard);
  const [current, setCurrent] = useState<Player>(0);
  const [passNotice, setPassNotice] = useState<string | null>(null);
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);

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
      setBoard(initialReversiBoard());
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setCurrent(starter);
      setPassNotice(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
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
        const passerSeat = snapshot.current === 0 ? 1 : 0;
        setPassNotice(
          `${localSeatLabel(passerSeat)}は置ける場所がないためパス`
        );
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
      if (!nextBoard) {
        playSfx("error", { volume: 0.7 });
        return;
      }
      const nextPlayer = reversiNextPlayer(nextBoard, current);
      setBoard(nextBoard);
      if (nextPlayer === null) {
        setLocalPhase("game-over");
        setPassNotice(null);
        return;
      }
      if (nextPlayer === current) {
        const passerSeat = current === 0 ? 1 : 0;
        setPassNotice(
          `${localSeatLabel(passerSeat)}は置ける場所がないためパス`
        );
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

  const lastPlaced = useLastPlaced(activeBoard, isEmptyCell);
  const fx = useReversiFx(activeBoard);
  // 置いた石の音と、裏返しの波に合わせたパタパタ音（CPU・オンライン相手の手も盤面差分で拾う）
  useSfxOnChange(fx.seq, () => {
    if (fx.placed === null) return;
    playSfx("stone-place");
    fx.flips.forEach((delayMs) => playSfx("flip", { delayMs }));
  });
  const roomPlayers = isOnline ? online.players : [];
  const displayPassNotice = playPlayerNotice(
    isOnline,
    roomPlayers,
    activePassNotice
  );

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
        title={en ? "Reversi" : "リバーシ"}
        description={en ? "Trap discs between your own to flip them. If you have no legal move, your turn passes automatically." : "挟んだ相手の石を裏返します。置ける場所がないときは自動でパスします。"}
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
      <style>{REVERSI_FX_CSS}</style>
      {isGameOver && winners && (
        <ResultPanel
          variant="inline"
          winners={winners}
          draw={winners.length > 1}
          sfxSeat={isOnline ? online.mySeat : undefined}
          details={
            <ReversiScoreCountUp
              counts={counts}
              labels={[
                en && !isOnline ? "Pink" : playSeatLabel(isOnline, roomPlayers, 0),
                en && !isOnline ? "Blue" : playSeatLabel(isOnline, roomPlayers, 1),
              ]}
            />
          }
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
        />
      )}

      {!isGameOver && (
      <div className="relative">
      <TurnBanner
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
        notice={en && displayPassNotice ? `${isOnline ? playSeatLabel(true, roomPlayers, 1 - activeCurrent) : activeCurrent === 0 ? "Blue" : "Pink"} passed. No legal moves.` : displayPassNotice ?? undefined}
        myTurn={isOnline ? online.isMyTurn : undefined}
      />
      {/* パスが出た手で、バナーの縁を一度だけ光らせる */}
      {displayPassNotice ? (
        <span
          key={`pass-${fx.seq}`}
          className="rv-pass-pulse pointer-events-none absolute inset-0 rounded-2xl"
          aria-hidden
        />
      ) : null}
      </div>
      )}

      <div
        data-board
        className={boardFrameClass("felt", "max-w-md p-1.5 sm:p-2.5")}
      >
        <div className="grid grid-cols-8 gap-px overflow-hidden rounded-lg bg-emerald-950/90">
          {activeBoard.map((cell, index) => {
            const canPlace = canInteract && legal.includes(index);
            const isLast = lastPlaced.has(index);
            const isDropped = fx.placed === index;
            const flipDelay = fx.flips.get(index);
            const isFlipping = flipDelay !== undefined && cell !== null;
            return (
              <button
                key={index}
                type="button"
                disabled={!canPlace}
                onClick={() => place(index)}
                className={`group relative flex aspect-square min-h-9 [perspective:420px] items-center justify-center bg-gradient-to-br from-emerald-700/90 to-emerald-800/90 sm:min-h-11 ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${
                  canPlace ? "cursor-pointer hover:from-emerald-600 hover:to-emerald-700" : ""
                }`}
                aria-label={
                  cell === 0
                    ? (en ? `Pink${isLast ? ", last move" : ""}` : `黒${isLast ? "（直前の一手）" : ""}`)
                    : cell === 1
                      ? (en ? `Blue${isLast ? ", last move" : ""}` : `白${isLast ? "（直前の一手）" : ""}`)
                      : canPlace
                        ? (en ? "Legal move" : "置けるマス")
                        : (en ? "Empty square" : "空マス")
                }
              >
                {cell === null ? (
                  canPlace ? (
                    <>
                      <span className={`${LEGAL_DOT_CLASS} h-[24%] w-[24%] group-hover:opacity-0`} />
                      {/* ホバーで手番の石を薄く予告 */}
                      <span
                        className={`pointer-events-none absolute h-[70%] w-[70%] rounded-full opacity-0 transition-opacity group-hover:opacity-50 motion-reduce:transition-none ${playerPieceClasses(activeCurrent)}`}
                        aria-hidden
                      />
                    </>
                  ) : null
                ) : (
                  <>
                  {isDropped ? (
                    <>
                      {/* 落ちてくる石の影と、着地の波紋 */}
                      <span
                        key={`shadow-${fx.seq}`}
                        className="rv-shadow pointer-events-none absolute h-[74%] w-[74%] translate-y-[6%] rounded-full bg-black/45 blur-[2px]"
                        aria-hidden
                      />
                      <span
                        key={`ripple-${fx.seq}`}
                        className="rv-ripple pointer-events-none absolute h-[74%] w-[74%] rounded-full border-2 border-white/70"
                        aria-hidden
                      />
                    </>
                  ) : null}
                  <span
                    key={
                      isDropped
                        ? `drop-${fx.seq}`
                        : isFlipping
                          ? `flip-${fx.seq}-${cell}`
                          : `stone-${cell}`
                    }
                    className={`relative h-[74%] w-[74%] rounded-full ${
                      isDropped ? "rv-drop" : isFlipping ? "rv-flip" : PIECE_IN_CLASS
                    } ${playerPieceClasses(cell)}`}
                    style={isFlipping ? { animationDelay: `${flipDelay}ms` } : undefined}
                  >
                    {isFlipping ? (
                      <>
                        {/* 裏返る前の色（半回転で消える） */}
                        <span
                          className={`rv-old-face absolute inset-0 rounded-full ${playerPieceClasses(cell === 0 ? 1 : 0)}`}
                          style={{ animationDelay: `${flipDelay}ms` }}
                          aria-hidden
                        />
                        <span
                          className="rv-flip-glint pointer-events-none absolute inset-0 rounded-full bg-white/70 blur-[1px]"
                          style={{ animationDelay: `${flipDelay}ms` }}
                          aria-hidden
                        />
                      </>
                    ) : null}
                    {isLast ? (
                      <span className="absolute left-1/2 top-1/2 h-[22%] w-[22%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/85 shadow animate-last-move motion-reduce:animate-none" />
                    ) : null}
                  </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

    </div>
  );
}

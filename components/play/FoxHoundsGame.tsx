"use client";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OnlineHoundsSeatPicker } from "@/components/play/shared/OnlineHoundsSeatPicker";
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
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  FoxHoundsFinaleLayer,
  FoxHoundsFxLayer,
  isFoxHoundsFxTarget,
  useFoxHoundsFx,
} from "@/components/play/fox-hounds/FoxHoundsFx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineHoundsSeat } from "@/hooks/useOnlineHoundsSeat";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import {
  type HoundsSeat,
  parseHoundsSeat,
  roleForSeat,
  seatForRole,
} from "@/lib/online/game-options";
import type { FoxHoundsOnlineState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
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
import { chooseFoxHoundsMove } from "@/lib/play/ai/fox-hounds";
import {
  applyFoxHoundsMove,
  FH_BOARD_LINES,
  FH_HIT_RADIUS,
  FH_NODE_POS,
  FH_VIEW_BOX,
  foxHoundsHareDestinations,
  foxHoundsHoundDestinations,
  foxHoundsWinMessage,
  foxHoundsWinner,
  initialFoxHounds,
  type FoxHoundsState,
  type FoxHoundsWinReason,
  type Player,
} from "@/lib/play/fox-hounds";
import { useCallback, useEffect, useMemo, useState } from "react";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyNode = (piece: number | null) => piece === null;

const PLAYER_LABELS = ["猟犬", "ウサギ"] as const;

const GAME_DESCRIPTION =
  "11個の点を線でつないだ盤で、猟犬3匹がウサギ1匹を囲い、ウサギは左端の列を目指します。猟犬が先手です。";

export function FoxHoundsGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("fox-hounds");
  const { houndsSeat, onHoundsSeatChange } = useOnlineHoundsSeat(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [state, setState] = useState<FoxHoundsState>(() => initialFoxHounds());
  const [selected, setSelected] = useState<number | null>(null);
  const [localWinner, setLocalWinner] = useState<Player | null>(null);
  const [localWinReason, setLocalWinReason] = useState<FoxHoundsWinReason | null>(
    null
  );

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
      (online.phase === "waiting" ||
        online.phase === "playing" ||
        online.phase === "finished")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    }
  }, [online.room?.code, online.phase, setPlayMode]);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      prepareLocalStart(kind);
      setState(initialFoxHounds());
      setSelected(null);
      setLocalWinner(null);
      setLocalWinReason(null);
      setLocalPhase("playing");
    },
    [recordLocalPlay, prepareLocalStart]
  );

  const applyCpuFoxHounds = useCallback(
    (
      snapshot: FoxHoundsState,
      move: { from: number; to: number }
    ) => {
      if (localPhase !== "playing") return;
      const next = applyFoxHoundsMove(snapshot, move.from, move.to);
      if (!next) return;
      setState(next);
      setSelected(null);
      const outcome = foxHoundsWinner(next, next.current);
      if (outcome) {
        setLocalWinner(outcome.winner);
        setLocalWinReason(outcome.reason);
        setLocalPhase("game-over");
      }
    },
    [localPhase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseFoxHoundsMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuFoxHounds,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as FoxHoundsOnlineState | null;
  const sessionHoundsSeat: HoundsSeat = useMemo(() => {
    if (!isOnline) return 0;
    if (
      onlineState &&
      (onlineState.houndsSeat === 0 || onlineState.houndsSeat === 1)
    ) {
      return onlineState.houndsSeat;
    }
    if (
      onlineState &&
      (onlineState.phase === "playing" || onlineState.phase === "game-over")
    ) {
      return parseHoundsSeat(online.room?.gameOptions);
    }
    return houndsSeat;
  }, [isOnline, onlineState, online.room?.gameOptions, houndsSeat]);

  const activeBoard = isOnline && onlineState ? onlineState.board : state.board;
  const activeCurrent = isOnline && onlineState ? onlineState.current : state.current;
  const activeStallTurns =
    isOnline && onlineState ? onlineState.stallTurns : state.stallTurns;
  const activeWinner = isOnline && onlineState ? onlineState.winner : localWinner;
  const activeWinReason =
    isOnline && onlineState ? onlineState.winReason : localWinReason;
  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const activeSelected =
    isOnline && !online.isMyTurn ? null : selected;

  const myRole = useMemo((): Player | null => {
    if (!isOnline || online.mySeat < 0) return null;
    return roleForSeat(online.mySeat, sessionHoundsSeat);
  }, [isOnline, online.mySeat, sessionHoundsSeat]);

  const destinations = useMemo(() => {
    if (activePhase !== "playing") return [];
    if (isOnline && myRole !== null && activeCurrent !== myRole) return [];
    if (activeCurrent === 1) {
      return foxHoundsHareDestinations(activeBoard);
    }
    if (activeSelected === null || activeBoard[activeSelected] !== 0) return [];
    return foxHoundsHoundDestinations(activeBoard, activeSelected);
  }, [activePhase, activeBoard, activeCurrent, activeSelected, isOnline, myRole]);

  const onNode = useCallback(
    (index: number) => {
      if (activePhase !== "playing") return;
      if (isOnline && (!online.isMyTurn || myRole !== activeCurrent)) return;
      if (!isOnline && (!humanTurn || cpuThinking)) return;

      const from =
        activeCurrent === 1 ? activeBoard.indexOf(1) : activeSelected;
      if (destinations.includes(index) && from !== null && from >= 0) {
        if (isOnline) {
          void online.handleMove({ type: "fox-hounds", from, to: index });
          setSelected(null);
          return;
        }
        const next = applyFoxHoundsMove(state, from, index);
        if (!next) return;
        setState(next);
        setSelected(null);
        const outcome = foxHoundsWinner(next, next.current);
        if (outcome) {
          setLocalWinner(outcome.winner);
          setLocalWinReason(outcome.reason);
          setLocalPhase("game-over");
        }
        return;
      }

      const piece = activeBoard[index];
      if (piece !== activeCurrent) {
        setSelected(null);
        return;
      }
      setSelected(index);
    },
    [
      activePhase,
      isOnline,
      online,
      destinations,
      activeSelected,
      state,
      activeBoard,
      activeCurrent,
      myRole,
      humanTurn,
      cpuThinking,
    ]
  );

  const onBoardPointer = useCallback(
    (event: React.PointerEvent<SVGSVGElement>) => {
      if (activePhase !== "playing") return;
      const svg = event.currentTarget;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;

      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const { x, y } = point.matrixTransform(ctm.inverse());

      let nearest = -1;
      let nearestDist = FH_HIT_RADIUS * FH_HIT_RADIUS;
      for (let node = 0; node < FH_NODE_POS.length; node++) {
        const pos = FH_NODE_POS[node];
        const dx = pos.x - x;
        const dy = pos.y - y;
        const dist = dx * dx + dy * dy;
        if (dist <= nearestDist) {
          nearestDist = dist;
          nearest = node;
        }
      }
      if (nearest >= 0) onNode(nearest);
    },
    [activePhase, onNode]
  );

  const hareFrom = activeBoard.indexOf(1);
  const lastPlaced = useLastPlaced(activeBoard, isEmptyNode);
  const { fx, finale } = useFoxHoundsFx(
    activeBoard,
    activePhase === "game-over" || online.phase === "finished" ? activeWinReason : null
  );
  // 駒が滑って止まる音。ウサギが突破したらきらめき
  usePieceMoveSfx(activeBoard, { place: "wood-place", slide: "slide", landDelayMs: 320 });
  useSfxOnChange(
    activePhase === "game-over" || online.phase === "finished" ? activeWinReason : null,
    (reason) => {
      if (reason === "hare-breakthrough") playSfx("sparkle", { delayMs: 360 });
    }
  );
  const roomPlayers = isOnline ? online.players : [];

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelected(null);
    setLocalWinner(null);
    setLocalWinReason(null);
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
        onStart={() => online.handleStart({ gameOptions: { houndsSeat } })}
        extra={
          <OnlineHoundsSeatPicker
            players={online.players}
            value={houndsSeat}
            onChange={online.isHost ? onHoundsSeatChange : undefined}
            readOnly={!online.isHost}
          />
        }
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="ウサギと猟犬"
        description={GAME_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) => (
          <>
            <LocalCpuSetupExtra
              kind={kind}
              difficulty={cpuDifficulty}
              onDifficultyChange={setCpuDifficulty}
              humanSeat={humanSeatPreference}
              onHumanSeatChange={setHumanSeatPreference}
              seatLabels={{ first: "猟犬（先手）", second: "ウサギ（後手）" }}
            />
            {kind === "cpu" && cpuDifficulty === "hard" && humanSeatPreference !== 0 ? (
              <p className="text-sm leading-relaxed text-fg-muted">
                「上級」の猟犬は間違えないので、ウサギでは勝てません。何手逃げられるか挑戦してみましょう。
              </p>
            ) : null}
          </>
        )}
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
      />
    );
  }

  const isGameOver = isOnline
    ? online.phase === "finished" && activeWinner !== null
    : activePhase === "game-over" && activeWinner !== null;
  const winnerSeats =
    isGameOver && activeWinner !== null
      ? isOnline
        ? [seatForRole(activeWinner, sessionHoundsSeat)]
        : [activeWinner]
      : null;

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ gameOptions: { houndsSeat } }),
    reset
  );

  const turnSeat =
    isOnline ? seatForRole(activeCurrent, sessionHoundsSeat) : activeCurrent;

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && winnerSeats && activeWinner !== null && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winnerSeats}
          winnersLabel={
            isOnline
              ? formatWinnersWithNames(roomPlayers, winnerSeats)
              : undefined
          }
          {...replayProps}
          replayExtra={
            isOnline && online.isHost ? (
              <OnlineHoundsSeatPicker
                players={online.players}
                value={houndsSeat}
                onChange={onHoundsSeatChange}
              />
            ) : undefined
          }
          details={
            <p className="text-fg-muted">
              {activeWinReason ? foxHoundsWinMessage(activeWinReason) : null}
            </p>
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={turnSeat}
          playerLabel={
            isOnline
              ? formatSeatLabel(
                  roomPlayers,
                  turnSeat,
                  PLAYER_LABELS[activeCurrent]
                )
              : localCpuTurnLabel(matchKind, activeCurrent, humanSeat,
                  `プレイヤー${activeCurrent + 1}（${PLAYER_LABELS[activeCurrent]}）`
                )
          }
          stats={[
            isOnline && myRole !== null
              ? `あなたは${PLAYER_LABELS[myRole]}`
              : null,
            activeCurrent === 0 && activeStallTurns > 0
              ? `猟犬の停滞 ${activeStallTurns}/10 手（10手でウサギの勝ち）`
              : null,
          ]
            .filter(Boolean)
            .join(" · ") || undefined}
          action={
            cpuThinking
              ? "CPUの手番…"
              : isOnline && !online.isMyTurn
                ? "相手の手番です"
                : undefined
          }
        />
      )}

      <div
        data-board
        className={boardFrameClass("space", "w-full max-w-xl p-2 sm:max-w-2xl sm:p-3")}
        aria-label="ウサギと猟犬の盤面"
      >
        <svg
          viewBox={`${FH_VIEW_BOX.x} ${FH_VIEW_BOX.y} ${FH_VIEW_BOX.width} ${FH_VIEW_BOX.height}`}
          className={`block h-auto w-full touch-manipulation ${isGameOver ? "" : "cursor-pointer"}`}
          aria-label="ウサギと猟犬の盤"
          onPointerDown={isGameOver ? undefined : onBoardPointer}
        >
          <defs>
            <radialGradient id="fh-node" cx="0.4" cy="0.35" r="0.8">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </radialGradient>
            <radialGradient id="fh-hare" cx="0.38" cy="0.3" r="0.8">
              <stop offset="0%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
            <radialGradient id="fh-hound" cx="0.38" cy="0.3" r="0.8">
              <stop offset="0%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#451a03" />
            </radialGradient>
          </defs>
          <rect
            x={FH_VIEW_BOX.x}
            y={FH_VIEW_BOX.y}
            width={FH_VIEW_BOX.width}
            height={FH_VIEW_BOX.height}
            rx="8"
            fill="#0f172a"
            opacity="0.35"
          />

          {FH_BOARD_LINES.map(([from, to]) => {
            const a = FH_NODE_POS[from];
            const b = FH_NODE_POS[to];
            return (
              <line
                key={`${from}-${to}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#7c87a6"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            );
          })}

          {FH_NODE_POS.map((pos, index) => {
            const piece = activeBoard[index];
            const isDest = destinations.includes(index);
            const isSel =
              activeSelected === index ||
              (activeCurrent === 1 &&
                index === hareFrom &&
                (!isOnline || myRole === 1));
            const isHare = piece === 1;
            const isHound = piece === 0;
            const isLast = lastPlaced.has(index);
            const animating = isFoxHoundsFxTarget(fx, index);

            return (
              <g key={index} className="pointer-events-none">
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSel ? 7.5 : 6}
                  fill={isHare && !animating ? "url(#fh-hare)" : isHound && !animating ? "url(#fh-hound)" : "url(#fh-node)"}
                  stroke={isSel ? "#fcd34d" : isDest ? "#bef264" : "#94a3b8"}
                  strokeWidth={isSel || isDest ? 2 : 1.2}
                  className="transition-all duration-200 motion-reduce:transition-none"
                />
                {isLast && !isSel ? (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={8.2}
                    fill="none"
                    stroke="#fde68a"
                    strokeWidth="1"
                    className="animate-last-move motion-reduce:animate-none"
                  />
                ) : null}
                {isDest && piece === null ? (
                  <circle cx={pos.x} cy={pos.y} r="2.2" fill="#bef264" />
                ) : null}
                {isHare && !animating ? (
                  <text
                    x={pos.x}
                    y={pos.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="9"
                    className="select-none"
                  >
                    🐇
                  </text>
                ) : null}
                {isHound && !animating ? (
                  <g transform={`translate(${pos.x} ${pos.y})`}>
                    <text
                      x={0}
                      y={0}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="8.5"
                      transform="scale(-1, 1)"
                      className="select-none"
                    >
                      🐕
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}
          <FoxHoundsFxLayer fx={fx} />
          <FoxHoundsFinaleLayer finale={finale} />
        </svg>
      </div>

      <p className="text-center text-xs text-fg-subtle">
        {isOnline
          ? "猟犬が先手（部屋で役割を決めます）"
          : "プレイヤー1＝猟犬（先手）、プレイヤー2＝ウサギ"}
      </p>
    </div>
  );
}

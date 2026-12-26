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
  PLAY_STACK_CLASS,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import { HEX_FX_CSS, HEX_PATH_STEP_MS } from "@/components/play/hex/hex-fx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import type { HexState as OnlineHexState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { localSeatLabel } from "@/lib/local-seat-label";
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
import { applyHexCpuChoice, chooseHexMove, type HexCpuChoice } from "@/lib/play/ai/hex";
import {
  applyHexSwap,
  declineHexSwap,
  HEX_GRID_STROKE,
  HEX_GRID_STROKE_WIDTH,
  HEX_STONE_COLORS,
  hexBoardEdges,
  hexCellFill,
  hexCenter,
  hexCoord,
  hexPolygonPoints,
  hexViewBox,
  hexWinPath,
  hexWinResult,
  initialHexState,
  placeHexStone,
  stoneForPlayer,
  type Board,
  type HexState as LocalHexState,
  type HexWinResult,
  type Player,
  type Stone,
} from "@/lib/play/hex";
import { playSfx, useCellsSfx } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyHexCell = (cell: Board[number]) => cell === null;

const VIEW_BOX = hexViewBox(1.6);

function stoneLabel(state: LocalHexState, player: Player): string {
  const stone = state.playerStone[player];
  return `${localSeatLabel(player)}（${HEX_STONE_COLORS[stone].label}）`;
}

type HexBoardProps = {
  board: Board;
  winPath: number[];
  hoverIndex: number | null;
  lastPlaced: number | null;
  previewStone: Stone | null;
  canPlace: boolean;
  onHover: (index: number | null) => void;
  onPlace: (index: number) => void;
};

function HexBoard({
  board,
  winPath,
  hoverIndex,
  lastPlaced,
  previewStone,
  canPlace,
  onHover,
  onPlace,
}: HexBoardProps) {
  const en = useEnglish();
  const boardEdges = useMemo(() => hexBoardEdges(), []);
  const winPathSet = useMemo(() => new Set(winPath), [winPath]);
  // 勝ち筋の点灯順（始点の辺 → 終点の辺）
  const winOrder = useMemo(
    () => new Map(winPath.map((index, i) => [index, i] as const)),
    [winPath]
  );
  const winPolyline = useMemo(
    () =>
      winPath
        .map((index) => {
          const { row, col } = hexCoord(index);
          const { x, y } = hexCenter(row, col);
          return `${x},${y}`;
        })
        .join(" "),
    [winPath]
  );
  const winDrawMs = Math.max(1, winPath.length) * HEX_PATH_STEP_MS;
  // オンラインでも直前の一手を出せるよう、盤の差分からも求める
  const derivedLast = useLastPlaced(board, isEmptyHexCell);
  const lastIndex = lastPlaced ?? (derivedLast.size === 1 ? [...derivedLast][0]! : null);

  return (
    <div
      data-board
      className="relative -mx-4 w-[calc(100%+2rem)] sm:mx-auto sm:w-full sm:max-w-4xl sm:overflow-hidden sm:rounded-2xl sm:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.75)] sm:ring-1 sm:ring-surface-border/70"
    >
      <style>{HEX_FX_CSS}</style>
      <svg
        viewBox={`${VIEW_BOX.x} ${VIEW_BOX.y} ${VIEW_BOX.width} ${VIEW_BOX.height}`}
        className="block h-auto w-full touch-manipulation"
        aria-label={en ? "Hex board" : "ヘックスの盤"}
        onMouseLeave={() => onHover(null)}
      >
        <defs>
          <filter id="hex-win-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feDropShadow dx="0" dy="0" stdDeviation="0.1" floodColor="#fbbf24" />
          </filter>
          {([0, 1] as const).map((stone) => (
            <radialGradient key={stone} id={`hex-stone-${stone}`} cx="0.36" cy="0.3" r="0.75">
              <stop offset="0%" stopColor={HEX_STONE_COLORS[stone].stroke} />
              <stop offset="45%" stopColor={HEX_STONE_COLORS[stone].fill} />
              <stop offset="100%" stopColor={stone === 0 ? "#991b1b" : "#1e3a8a"} />
            </radialGradient>
          ))}
        </defs>

        <rect
          x={VIEW_BOX.x}
          y={VIEW_BOX.y}
          width={VIEW_BOX.width}
          height={VIEW_BOX.height}
          fill="#111827"
          rx="0.4"
        />

        {board.map((cell, index) => {
          const { row, col } = hexCoord(index);
          const points = hexPolygonPoints(row, col);

          return (
            <polygon
              key={`fill-${index}`}
              points={points}
              fill={hexCellFill(row, col, winPathSet.has(index))}
              className={
                cell === null && canPlace
                  ? "cursor-pointer outline-none focus-visible:stroke-white focus-visible:[stroke-width:0.1]"
                  : ""
              }
              tabIndex={cell === null && canPlace ? 0 : undefined}
              role={cell === null && canPlace ? "button" : undefined}
              aria-label={
                cell === null && canPlace
                  ? en ? `Row ${row + 1}, column ${col + 1}, empty` : `空きマス ${row + 1}行 ${col + 1}列`
                  : undefined
              }
              onMouseEnter={() => {
                if (cell === null && canPlace) onHover(index);
              }}
              onFocus={() => {
                if (cell === null && canPlace) onHover(index);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onPlace(index);
                }
              }}
              onClick={() => onPlace(index)}
            />
          );
        })}

        {boardEdges.map((edge, i) => (
          <line
            key={i}
            x1={edge.a.x}
            y1={edge.a.y}
            x2={edge.b.x}
            y2={edge.b.y}
            stroke={HEX_GRID_STROKE}
            strokeWidth={HEX_GRID_STROKE_WIDTH}
            strokeLinecap="round"
            className="pointer-events-none"
          />
        ))}

        {board.map((cell, index) => {
          const { row, col } = hexCoord(index);
          const points = hexPolygonPoints(row, col);
          const isWinCell = winPathSet.has(index);
          const isHover = hoverIndex === index && cell === null && canPlace;
          const isLast = lastIndex === index;
          const order = winOrder.get(index);
          const lightDelay =
            order === undefined ? undefined : { animationDelay: `${order * HEX_PATH_STEP_MS}ms` };
          const center = hexCenter(row, col);

          return (
            <g key={`piece-${index}`} className="pointer-events-none">
              {cell !== null && isLast && (
                // 置いたマスのタイルが石の色に光る
                <polygon
                  key={`flash-${index}-${cell}`}
                  points={points}
                  fill={HEX_STONE_COLORS[cell].stroke}
                  className="hex-flash"
                />
              )}
              {isWinCell && (
                <polygon
                  points={points}
                  fill="#fde68a"
                  className="hex-tile-flash"
                  style={lightDelay}
                />
              )}
              {isHover && previewStone !== null && (
                <polygon
                  points={points}
                  fill={HEX_STONE_COLORS[previewStone].fill}
                  opacity={0.32}
                />
              )}
              {isWinCell && (
                <polygon
                  points={points}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth={0.09}
                  opacity={0.9}
                  filter="url(#hex-win-glow)"
                  className="hex-fx-box hex-light"
                  style={lightDelay}
                />
              )}
              {cell !== null && (
                <circle
                  cx={center.x}
                  cy={center.y}
                  r={isLast ? 0.44 : 0.4}
                  fill={`url(#hex-stone-${cell})`}
                  stroke={HEX_STONE_COLORS[cell].stroke}
                  strokeWidth={0.05}
                  className={`origin-center transition-all duration-200 [transform-box:fill-box] motion-reduce:transition-none ${
                    isLast ? "hex-pop" : ""
                  }`}
                  filter={isWinCell ? "url(#hex-win-glow)" : undefined}
                />
              )}
              {cell !== null && isLast && (
                // 置いた石から広がる波紋
                <circle
                  key={`ripple-${index}-${cell}`}
                  cx={center.x}
                  cy={center.y}
                  r={0.42}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={0.06}
                  className="hex-fx-box hex-ripple"
                />
              )}
              {cell !== null && isLast && !isWinCell && (
                <circle
                  cx={hexCenter(row, col).x}
                  cy={hexCenter(row, col).y}
                  r={0.1}
                  fill="#ffffff"
                  className="animate-last-move motion-reduce:animate-none"
                />
              )}
            </g>
          );
        })}

        {winPath.length > 1 && (
          // 勝ち筋の中心を結ぶ光の線（始点の辺から伸びる）
          <g className="pointer-events-none" key={winPolyline}>
            <polyline
              points={winPolyline}
              fill="none"
              stroke="#fbbf24"
              strokeWidth={0.34}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              className="hex-path hex-path-glow"
              style={{
                filter: "blur(0.12px)",
                animationDuration: `${winDrawMs}ms, 1.6s`,
                animationDelay: `0ms, ${winDrawMs}ms`,
              }}
            />
            <polyline
              points={winPolyline}
              fill="none"
              stroke="#fffbeb"
              strokeWidth={0.1}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              className="hex-path"
              style={{ animationDuration: `${winDrawMs}ms` }}
            />
          </g>
        )}
      </svg>
    </div>
  );
}

export function HexGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("hex");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [game, setGame] = useState<LocalHexState>(() => initialHexState());
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [lastPlaced, setLastPlaced] = useState<number | null>(null);
  const [winResult, setWinResult] = useState<HexWinResult | null>(null);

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
    turnPlayer: game.current,
  });

  const localSnapshotRef = useStateRef(game);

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
      const base = initialHexState();
      const starter =
        kind === "pvp" ? resolveFirstPlayerChoice(localFirstChoice, 2) : 0;
      setGame({ ...base, current: starter as LocalHexState["current"] });
      setHoverIndex(null);
      setLastPlaced(null);
      setWinResult(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
  );

  const applyCpuHex = useCallback(
    (snapshot: LocalHexState, choice: HexCpuChoice) => {
      if (localPhase !== "playing") return;
      const next = applyHexCpuChoice(snapshot, choice);
      if (!next) return;
      setGame(next);
      setLastPlaced(typeof choice === "number" ? choice : null);
      const win = hexWinResult(next.board);
      if (win) {
        setWinResult(win);
        setLocalPhase("game-over");
      }
    },
    [localPhase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state: game,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseHexMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuHex,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const resetLocal = useCallback(() => {
    setGame(initialHexState());
    setHoverIndex(null);
    setLastPlaced(null);
    setWinResult(null);
    setLocalPhase("playing");
  }, []);

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as OnlineHexState | null;

  const activeBoard = isOnline && onlineState ? onlineState.board : game.board;
  // 石を置く音。スワップ（石の持ち主が入れ替わる）は裏返しの音
  useCellsSfx(activeBoard, isEmptyHexCell, ({ placed, changed, emptied }) => {
    if (placed.length > 0) playSfx("stone-place");
    else if (changed.length > 0 || emptied.length > 0) playSfx("flip");
  });
  const activeCurrent = isOnline && onlineState ? onlineState.current : game.current;
  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const localWinners =
    winResult ? [game.playerStone.indexOf(winResult.winner)] : null;
  const onlineWinners =
    isOnline && onlineState?.winner !== null ? [onlineState!.winner!] : null;
  const winners = isOnline ? onlineWinners : localWinners;

  const winPath = useMemo(() => {
    if (isOnline && onlineState?.winner !== null && onlineState?.winner !== undefined) {
      return hexWinPath(onlineState.board, onlineState.winner) ?? [];
    }
    return winResult?.path ?? [];
  }, [isOnline, onlineState, winResult]);

  const handleLocalPlace = useCallback(
    (index: number) => {
      if (localPhase !== "playing" || game.swapPending) return;
      const result = placeHexStone(game, index);
      if (!result) return;
      setLastPlaced(index);
      setGame(result.next);
      if (result.win) {
        setWinResult(result.win);
        setLocalPhase("game-over");
      }
    },
    [localPhase, game]
  );

  const handleSwap = useCallback(() => {
    if (localPhase !== "playing" || !game.swapPending) return;
    setGame(applyHexSwap(game));
    setLastPlaced(null);
  }, [localPhase, game]);

  const handleDeclineSwap = useCallback(() => {
    if (localPhase !== "playing" || !game.swapPending) return;
    setGame(declineHexSwap(game));
  }, [localPhase, game]);

  const place = useCallback(
    (index: number) => {
      if (isOnline) {
        if (!online.isMyTurn || activePhase !== "playing") return;
        void online.handleMove({ type: "place", index });
        return;
      }
      handleLocalPlace(index);
    },
    [isOnline, online, activePhase, handleLocalPlace]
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

  const isGameOver = activePhase === "game-over" && winners !== null;
  const canPlace =
    (isOnline ? online.isMyTurn : humanTurn) &&
    !isGameOver &&
    !game.swapPending &&
    !cpuThinking;
  const previewStone = isOnline
    ? (activeCurrent as Stone)
    : stoneForPlayer(game, game.current);
  const roomPlayers = isOnline ? online.players : [];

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
    const playOptions = onlineEnabled
      ? "1人ならCPU対戦、友だちとは同じ画面やオンラインで対戦できます。"
      : "1人ならCPU対戦、友だちとは同じ画面で対戦できます。";
    return (
      <OnlineSetupPanel
        title={en ? "Hex" : "ヘックス"}
        description={en ? "Connect two sides of the 11 × 11 board. Red connects top to bottom, blue connects left to right." : `${playOptions}11×11の盤で、赤は上と下、青は左と右の辺を自分の石でつなげば勝ちです。`}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) =>
          kind === "pvp" ? (
            <LocalFirstPlayerPicker
              seatLabels={en ? ["Red", "Blue"] : undefined}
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

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  const justSwapped =
    !isOnline &&
    !game.swapPending &&
    game.firstMoveIndex !== null &&
    game.board[game.firstMoveIndex] === game.playerStone[1] &&
    game.board.filter((cell) => cell !== null).length === 1;

  const turnAction = cpuThinking
    ? (en ? "CPU thinking…" : "CPUの手番…")
    : isOnline
      ? !online.isMyTurn
        ? (en ? "Waiting for opponent" : "相手の手番です")
        : activeCurrent === 0
          ? (en ? "Connect top to bottom" : "南北の辺をつなぐ")
          : (en ? "Connect left to right" : "東西の辺をつなぐ")
      : game.swapPending
        ? (en ? "Swap or place a stone" : "スワップするか、そのまま打ってください")
        : previewStone === 0
          ? (en ? "Connect top to bottom" : "南北の辺をつなぐ")
          : (en ? "Connect left to right" : "東西の辺をつなぐ");

  const winDetails = isOnline && onlineState?.winner !== null
    ? en ? `${getSeatDisplayName(roomPlayers, onlineState!.winner!)} connected both edges.` : `${getSeatDisplayName(roomPlayers, onlineState!.winner!)} が両端をつなぎました。`
    : winResult
      ? en ? `${winResult.winner === 0 ? "Red" : "Blue"} connected both edges.` : `${HEX_STONE_COLORS[winResult.winner].label}が両端をつなぎました。`
      : null;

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
              : en && winResult
                ? localCpuTurnLabel(matchKind, winners[0] as Player, humanSeat,
                    winResult.winner === 0 ? "Red" : "Blue")
                : undefined
          }
          onReplay={isOnline ? undefined : () => setLocalPhase("setup")}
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
            winDetails ? <p className="text-fg-muted">{winDetails}</p> : undefined
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={activeCurrent}
          playerLabel={
            isOnline
              ? formatSeatLabel(roomPlayers, activeCurrent)
              : localCpuTurnLabel(matchKind, game.current, humanSeat,
                  en ? (game.playerStone[game.current] === 0 ? "Red" : "Blue") : stoneLabel(game, game.current)
                )
          }
          action={turnAction}
          notice={
            justSwapped
              ? (en ? "Swapped: the first stone is now blue" : "スワップで、最初の石が青になりました")
              : undefined
          }
        />
      )}

      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-fg-subtle">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#ff7d9e]" />
          {en ? "Red: top to bottom" : "赤：南北"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#62b4ff]" />
          {en ? "Blue: left to right" : "青：東西"}
        </span>
        {!isOnline && !isGameOver && (
          <button
            type="button"
            onClick={resetLocal}
            className="min-h-8 rounded-full border border-surface-border bg-surface-raised/60 px-3 py-1 text-fg-muted transition hover:border-white/20 hover:text-slate-200"
          >
            {en ? "Reset" : "リセット"}
          </button>
        )}
      </div>

      <HexBoard
        board={activeBoard}
        winPath={winPath}
        hoverIndex={hoverIndex}
        lastPlaced={isOnline ? null : lastPlaced}
        previewStone={previewStone}
        canPlace={canPlace}
        onHover={setHoverIndex}
        onPlace={place}
      />

      {!isOnline && game.swapPending && !isGameOver && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleSwap}
            className="rounded-full border border-sky-400/50 bg-sky-500/15 px-4 py-2 text-sm font-medium text-sky-200 transition hover:bg-sky-500/25"
          >
            {en ? "Swap (take the first stone)" : "スワップ（最初の石を自分のものにする）"}
          </button>
          <button
            type="button"
            onClick={handleDeclineSwap}
            className="btn-secondary btn-sm rounded-full"
          >
            {en ? "Keep playing" : "そのまま打つ"}
          </button>
        </div>
      )}
    </div>
  );
}

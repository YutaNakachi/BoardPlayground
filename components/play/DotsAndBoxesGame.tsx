"use client";

import { useEnglish } from "@/hooks/useEnglish";
import { englishLabel } from "@/lib/i18n/play";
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
import {
  PlaySetupSection,
  PlaySetupStack,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  DB_FX_CSS,
  DbSparkles,
  useDbBoxFx,
} from "@/components/play/dots-and-boxes/dots-and-boxes-fx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineDotsBoxesSize } from "@/hooks/useOnlineDotsBoxesSize";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import type { DotsBoxesOnlineState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import {
  playSeatDisplayName,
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
import { chooseDotsBoxesMove } from "@/lib/play/ai/dots-and-boxes";
import { getPlayerFill } from "@/lib/player-colors";
import {
  DOTS_BOXES_SIZE_OPTIONS,
  drawDotsBoxesEdge,
  dotsBoxesWinners,
  edgeKey,
  initialDotsBoxes,
  type DotsBoxesSize,
  type DotsBoxesState,
  type Edge,
} from "@/lib/play/dots-and-boxes";
import { playSfx, useCellsSfx, useSfxOnChange } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const isEmptyEdge = (owner: number | null) => owner === null;

function edgeMidpoint(
  edge: Edge,
  rows: number,
  cols: number
): { x: number; y: number } {
  const unitX = 100 / cols;
  const unitY = 100 / rows;
  if (edge.kind === "h") {
    return {
      x: (edge.col + 0.5) * unitX,
      y: edge.row * unitY,
    };
  }
  return {
    x: edge.col * unitX,
    y: (edge.row + 0.5) * unitY,
  };
}

function DotsBoxesSizePicker({
  value,
  onChange,
  readOnly,
}: {
  value: DotsBoxesSize;
  onChange?: (size: DotsBoxesSize) => void;
  readOnly?: boolean;
}) {
  const en = useEnglish();
  return (
    <PlaySetupSection label={en ? "Board size" : "盤面サイズ"}>
      {readOnly ? (
        <p className="text-center text-sm font-medium text-white">
          {value}×{value}
        </p>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          {DOTS_BOXES_SIZE_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onChange?.(option)}
              className={`min-w-14 px-4 py-2 ${setupPillClass(value === option)}`}
            >
              {option}×{option}
            </button>
          ))}
        </div>
      )}
    </PlaySetupSection>
  );
}

const SETUP_DESCRIPTION_EN =
  "Draw lines between dots. The player who completes more boxes wins. Completing a box gives you another line.";

const SETUP_DESCRIPTION =
  "隣り合う点を線でつなぎ、より多くの箱を完成させた方が勝ちです。箱を取れたらもう1本引けます。";

export function DotsAndBoxesGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("dots-and-boxes");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const { size: onlineSize, onSizeChange: onOnlineSizeChange } =
    useOnlineDotsBoxesSize(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [size, setSize] = useState<DotsBoxesSize>(4);
  const [state, setState] = useState<DotsBoxesState>(() => initialDotsBoxes(4));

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
      const base = initialDotsBoxes(size);
      const starter =
        kind === "pvp" ? resolveFirstPlayerChoice(localFirstChoice, 2) : 0;
      setState({ ...base, current: starter as DotsBoxesState["current"] });
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart, size]
  );

  const applyCpuDraw = useCallback(
    (snapshot: DotsBoxesState, edge: Edge) => {
      if (localPhase !== "playing" || snapshot.over) return;
      const next = drawDotsBoxesEdge(snapshot, edge);
      if (!next) return;
      setState(next);
      if (next.over) setLocalPhase("game-over");
    },
    [localPhase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseDotsBoxesMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuDraw,
    canActOnSnapshot: (snapshot) =>
      !snapshot.over && snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as DotsBoxesOnlineState | null;

  const activeState: DotsBoxesState =
    isOnline && onlineState
      ? onlineState
      : state;
  const activePhase =
    isOnline && onlineState
      ? onlineState.phase === "game-over" || onlineState.over
        ? "game-over"
        : "playing"
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const bannerSeat: number =
    isOnline && online.currentPlayer !== null
      ? online.currentPlayer
      : activeState.current;

  const draw = useCallback(
    (edge: Edge) => {
      if (isOnline) {
        if (!online.isMyTurn || activePhase !== "playing") return;
        void online.handleMove({
          type: "dots-boxes",
          kind: edge.kind,
          row: edge.row,
          col: edge.col,
        });
        return;
      }
      if (localPhase !== "playing" || state.over) return;
      const next = drawDotsBoxesEdge(state, edge);
      if (!next) return;
      setState(next);
      if (next.over) setLocalPhase("game-over");
    },
    [isOnline, online, activePhase, localPhase, state]
  );

  const winners = useMemo(() => {
    if (activePhase !== "game-over") return null;
    return dotsBoxesWinners(activeState.scores);
  }, [activePhase, activeState.scores]);

  const { rows, cols } = activeState;

  const horizontalEdges = useMemo(() => {
    const edges: Edge[] = [];
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col < cols; col++) {
        edges.push({ kind: "h", row, col });
      }
    }
    return edges;
  }, [rows, cols]);

  const verticalEdges = useMemo(() => {
    const edges: Edge[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col <= cols; col++) {
        edges.push({ kind: "v", row, col });
      }
    }
    return edges;
  }, [rows, cols]);

  // 表示専用：直前に引かれた線・ホバー中の線
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const edgeIndex = useMemo(() => {
    const map = new Map<string, number>();
    [...horizontalEdges, ...verticalEdges].forEach((edge, i) => map.set(edgeKey(edge), i));
    return map;
  }, [horizontalEdges, verticalEdges]);
  const edgeOwnerCells = useMemo(
    () =>
      [...horizontalEdges, ...verticalEdges].map(
        (edge) => activeState.edgeOwners[edgeKey(edge)] ?? null
      ),
    [horizontalEdges, verticalEdges, activeState.edgeOwners]
  );
  const lastEdges = useLastPlaced(edgeOwnerCells, isEmptyEdge);
  const boxFx = useDbBoxFx(
    activeState.owners,
    Object.keys(activeState.edgeOwners).length
  );
  // 線を引く音と、箱が完成したチャイム（箱の演出のタイミングに合わせる）
  useCellsSfx(edgeOwnerCells, isEmptyEdge, ({ placed }) => {
    if (placed.length > 0) playSfx("line-draw");
  });
  useSfxOnChange(boxFx.seq, () => {
    boxFx.boxes.forEach((delayMs) => playSfx("box-complete", { delayMs }));
  });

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

  const startParams = {
    firstPlayer,
    gameOptions: { size: onlineSize },
  };

  const hostLobbyExtra = (
    <PlaySetupStack>
      <DotsBoxesSizePicker
        value={onlineSize}
        onChange={online.isHost ? onOnlineSizeChange : undefined}
        readOnly={!online.isHost}
      />
      <OnlineFirstPlayerPicker
        players={online.players}
        value={firstPlayer}
        onChange={online.isHost ? onFirstPlayerChange : undefined}
        readOnly={!online.isHost}
      />
    </PlaySetupStack>
  );

  const sizeSelector = <DotsBoxesSizePicker value={size} onChange={setSize} />;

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
        title={en ? "Dots and Boxes" : "ドット・アンド・ボックス"}
        description={en ? SETUP_DESCRIPTION_EN : SETUP_DESCRIPTION}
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
                  {sizeSelector}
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

  const isGameOver = activePhase === "game-over" && winners !== null;
  const canInteract =
    (isOnline ? online.isMyTurn : humanTurn) && !isGameOver && !cpuThinking;
  const totalBoxes = rows * cols;
  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch(startParams),
    reset
  );

  return (
    <div className={PLAY_STACK_CLASS}>
      <style>{DB_FX_CSS}</style>
      {isGameOver && winners && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          draw={winners.length > 1}
          winnersLabel={playWinnersLabel(isOnline, roomPlayers, winners)}
          {...replayProps}
          replayExtra={
            isOnline && online.isHost ? (
              <>
                <DotsBoxesSizePicker
                  value={onlineSize}
                  onChange={onOnlineSizeChange}
                  readOnly={false}
                />
                <div className="mt-4">
                  <OnlineFirstPlayerPicker
                    players={online.players}
                    value={firstPlayer}
                    onChange={onFirstPlayerChange}
                  />
                </div>
              </>
            ) : undefined
          }
          details={
            <ul className="space-y-1 text-fg-muted">
              <li>
                {en && !isOnline ? englishLabel(playSeatDisplayName(isOnline, roomPlayers, 0)) : playSeatDisplayName(isOnline, roomPlayers, 0)}{en ? ": " : "："}
                {en ? `${activeState.scores[0]} ${activeState.scores[0] === 1 ? "box" : "boxes"}` : `${activeState.scores[0]}箱`}
              </li>
              <li>
                {en && !isOnline ? englishLabel(playSeatDisplayName(isOnline, roomPlayers, 1)) : playSeatDisplayName(isOnline, roomPlayers, 1)}{en ? ": " : "："}
                {en ? `${activeState.scores[1]} ${activeState.scores[1] === 1 ? "box" : "boxes"}` : `${activeState.scores[1]}箱`}
              </li>
            </ul>
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={bannerSeat}
          playerLabel={localCpuTurnLabel(
            matchKind,
            bannerSeat as 0 | 1,
            humanSeat,
            playSeatLabel(isOnline, roomPlayers, bannerSeat)
          )}
          action={
            cpuThinking
              ? (en ? "CPU thinking…" : "CPUの手番…")
              : isOnline && !online.isMyTurn
                ? (en ? "Waiting for opponent" : "相手の手番です")
                : (en ? "Draw one line" : "線を1本引く")
          }
          notice={boxFx.streak >= 2 ? (en ? `${boxFx.streak} boxes in a row!` : `${boxFx.streak}箱連続！`) : undefined}
        />
      )}

      <p className="text-center text-xs text-fg-subtle">
        {en ? `${rows} × ${cols} (${totalBoxes} boxes)` : `${rows}×${cols}（${totalBoxes}箱）`}
      </p>

      <div data-board className={boardFrameClass("slate", "w-full max-w-md p-4 sm:p-5")}>
      <div className="relative aspect-square w-full">
        <svg viewBox="-3 -3 106 106" className="h-full w-full overflow-visible" onMouseLeave={() => setHoverEdge(null)}>
          {activeState.owners.map((owner, index) => {
            if (owner === null) return null;
            const row = Math.floor(index / cols);
            const col = index % cols;
            const delay = boxFx.boxes.get(index);
            const fresh = delay !== undefined;
            const rectProps = {
              x: (col * 100) / cols,
              y: (row * 100) / rows,
              width: 100 / cols,
              height: 100 / rows,
              fill: getPlayerFill(owner),
            };
            return (
              <g key={`fill-${index}`}>
                <rect
                  key={fresh ? `fill-${boxFx.seq}` : "fill"}
                  {...rectProps}
                  opacity="0.18"
                  className={
                    fresh
                      ? "db-fill"
                      : "animate-piece-in origin-center [transform-box:fill-box] motion-reduce:animate-none"
                  }
                  style={fresh ? { animationDelay: `${delay}ms` } : undefined}
                />
                {fresh ? (
                  // 完成した箱に色が広がる
                  <rect
                    key={`wash-${boxFx.seq}`}
                    {...rectProps}
                    className="db-box db-wash pointer-events-none"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ) : null}
              </g>
            );
          })}
          {Array.from({ length: rows + 1 }, (_, row) =>
            Array.from({ length: cols + 1 }, (_, col) => (
              <circle
                key={`dot-${row}-${col}`}
                cx={(col * 100) / cols}
                cy={(row * 100) / rows}
                r="1.9"
                fill="#e2e8f0"
                className="pointer-events-none"
              />
            ))
          )}

          {activeState.owners.map((owner, index) => {
            if (owner === null) return null;
            const row = Math.floor(index / cols);
            const col = index % cols;
            const x = ((col + 0.5) * 100) / cols;
            const y = ((row + 0.5) * 100) / rows;
            const delay = boxFx.boxes.get(index);
            const fresh = delay !== undefined;
            return (
              <g key={`box-${index}`}>
              <text
                key={fresh ? `num-${boxFx.seq}` : "num"}
                x={x}
                y={y}
                className={fresh ? "db-box db-num" : undefined}
                style={fresh ? { animationDelay: `${delay + 120}ms` } : undefined}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={rows >= 5 ? "5" : "7"}
                fontWeight="700"
                fill={getPlayerFill(owner)}
              >
                {owner + 1}
              </text>
              {fresh ? (
                <DbSparkles
                  key={`spark-${boxFx.seq}`}
                  cx={x}
                  cy={y}
                  reach={Math.min(100 / cols, 100 / rows) * 0.62}
                  color={getPlayerFill(owner)}
                  delayMs={delay + 60}
                />
              ) : null}
              </g>
            );
          })}

          {horizontalEdges.map((edge) => {
            const { x, y } = edgeMidpoint(edge, rows, cols);
            const key = edgeKey(edge);
            const owner = activeState.edgeOwners[key];
            const drawn = owner !== undefined;
            return (
              <g key={key}>
                <line
                  x1={(edge.col * 100) / cols}
                  y1={(edge.row * 100) / rows}
                  x2={((edge.col + 1) * 100) / cols}
                  y2={(edge.row * 100) / rows}
                  stroke={
                    drawn
                      ? getPlayerFill(owner)
                      : hoverEdge === key && canInteract
                        ? getPlayerFill(bannerSeat)
                        : canInteract
                          ? "rgba(148,163,184,0.22)"
                          : "transparent"
                  }
                  strokeWidth={drawn ? 2.5 : hoverEdge === key && canInteract ? 2.2 : 1}
                  strokeDasharray={drawn || hoverEdge === key ? undefined : "1.5 2"}
                  strokeLinecap="round"
                  opacity={!drawn && hoverEdge === key ? 0.6 : 1}
                  pathLength={drawn ? 1 : undefined}
                  className={`pointer-events-none ${
                    drawn && lastEdges.has(edgeIndex.get(key) ?? -1) ? "db-draw" : ""
                  }`}
                />
                {drawn && lastEdges.has(edgeIndex.get(key) ?? -1) ? (
                  <line
                    x1={(edge.col * 100) / cols}
                    y1={(edge.row * 100) / rows}
                    x2={((edge.col + 1) * 100) / cols}
                    y2={(edge.row * 100) / rows}
                    stroke="#ffffff"
                    strokeWidth="0.8"
                    strokeLinecap="round"
                    className="pointer-events-none animate-last-move motion-reduce:animate-none"
                  />
                ) : null}
                {!drawn ? (
                  <circle
                    cx={x}
                    cy={y}
                    r="6"
                    fill="transparent"
                    stroke="transparent"
                    className={canInteract ? "cursor-pointer outline-none focus-visible:fill-white/20 focus-visible:stroke-white focus-visible:[stroke-width:0.6]" : ""}
                    tabIndex={canInteract ? 0 : undefined}
                    role={canInteract ? "button" : undefined}
                    aria-label={canInteract ? (en ? `Draw horizontal line (row ${edge.row + 1}, column ${edge.col + 1})` : `横の線を引く（${edge.row + 1}行 ${edge.col + 1}列）`) : undefined}
                    onMouseEnter={() => setHoverEdge(key)}
                    onFocus={() => setHoverEdge(key)}
                    onBlur={() => setHoverEdge(null)}
                    onKeyDown={(e) => {
                      if (canInteract && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        draw(edge);
                      }
                    }}
                    onClick={() => canInteract && draw(edge)}
                  >
                    <title>{en ? "Draw horizontal line" : "横の線を引く"}</title>
                  </circle>
                ) : null}
              </g>
            );
          })}

          {verticalEdges.map((edge) => {
            const { x, y } = edgeMidpoint(edge, rows, cols);
            const key = edgeKey(edge);
            const owner = activeState.edgeOwners[key];
            const drawn = owner !== undefined;
            return (
              <g key={key}>
                <line
                  x1={(edge.col * 100) / cols}
                  y1={(edge.row * 100) / rows}
                  x2={(edge.col * 100) / cols}
                  y2={((edge.row + 1) * 100) / rows}
                  stroke={
                    drawn
                      ? getPlayerFill(owner)
                      : hoverEdge === key && canInteract
                        ? getPlayerFill(bannerSeat)
                        : canInteract
                          ? "rgba(148,163,184,0.22)"
                          : "transparent"
                  }
                  strokeWidth={drawn ? 2.5 : hoverEdge === key && canInteract ? 2.2 : 1}
                  strokeDasharray={drawn || hoverEdge === key ? undefined : "1.5 2"}
                  strokeLinecap="round"
                  opacity={!drawn && hoverEdge === key ? 0.6 : 1}
                  pathLength={drawn ? 1 : undefined}
                  className={`pointer-events-none ${
                    drawn && lastEdges.has(edgeIndex.get(key) ?? -1) ? "db-draw" : ""
                  }`}
                />
                {drawn && lastEdges.has(edgeIndex.get(key) ?? -1) ? (
                  <line
                    x1={(edge.col * 100) / cols}
                    y1={(edge.row * 100) / rows}
                    x2={(edge.col * 100) / cols}
                    y2={((edge.row + 1) * 100) / rows}
                    stroke="#ffffff"
                    strokeWidth="0.8"
                    strokeLinecap="round"
                    className="pointer-events-none animate-last-move motion-reduce:animate-none"
                  />
                ) : null}
                {!drawn ? (
                  <circle
                    cx={x}
                    cy={y}
                    r="6"
                    fill="transparent"
                    stroke="transparent"
                    className={canInteract ? "cursor-pointer outline-none focus-visible:fill-white/20 focus-visible:stroke-white focus-visible:[stroke-width:0.6]" : ""}
                    tabIndex={canInteract ? 0 : undefined}
                    role={canInteract ? "button" : undefined}
                    aria-label={canInteract ? (en ? `Draw vertical line (row ${edge.row + 1}, column ${edge.col + 1})` : `縦の線を引く（${edge.row + 1}行 ${edge.col + 1}列）`) : undefined}
                    onMouseEnter={() => setHoverEdge(key)}
                    onFocus={() => setHoverEdge(key)}
                    onBlur={() => setHoverEdge(null)}
                    onKeyDown={(e) => {
                      if (canInteract && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        draw(edge);
                      }
                    }}
                    onClick={() => canInteract && draw(edge)}
                  >
                    <title>{en ? "Draw vertical line" : "縦の線を引く"}</title>
                  </circle>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
      </div>
    </div>
  );
}

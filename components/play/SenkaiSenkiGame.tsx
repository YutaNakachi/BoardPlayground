"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  LEGAL_DOT_CLASS,
  PLAY_STACK_CLASS,
  SELECTED_RING_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  CommandWreck,
  FINALE_CLEAR_MS,
  FX_CLEAR_MS,
  SENKAI_FX_CSS,
  SenkaiFxOverlay,
  actorWrapperStyle,
  buildSenkaiFx,
  SHOT_TRAVEL_MS,
  SLIDE_MS,
  impactDelay,
  measureBoard,
  turnStyle,
  usePrefersReducedMotion,
  type SenkaiFx,
} from "@/components/play/senkai-senki/SenkaiFx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { SenkaiSenkiOnlineState } from "@/lib/online/move-types";
import { playWinnersLabel, playSeatLabel } from "@/lib/local-seat-label";
import type { PlayMode } from "@/lib/online/types";
import { chooseMove } from "@/lib/play/senkai-senki/ai";
import {
  applySenkaiAction,
  initialSenkaiSenki,
  legalMovesForPiece,
  isEdgeStuck,
  legalRotationFacings,
  pieceHasFacing,
  pieceLabel,
  shootTarget,
  ssCoord,
  SS_COLS,
  winReasonLabel,
  type Facing,
  type Player,
  type SenkaiAction,
  type SenkaiPiece,
  type SenkaiState,
} from "@/lib/play/senkai-senki";
import { playSfx } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const SETUP_DESCRIPTION =
  "砲塔の向きと役割が異なる戦車で、相手の指揮車を撃破する2人用ゲーム。軽戦車・重戦車は射撃、特攻車は体当たり、指揮車は8方向に動けます。";

function visualFacing(facing: Facing, boardFlipped: boolean): Facing {
  if (!boardFlipped) return facing;
  return ((facing + 2) % 4) as Facing;
}

const FACING_DEG: Record<Facing, number> = {
  0: 0,
  1: 90,
  2: 180,
  3: 270,
};

const FACING_LABEL: Record<Facing, string> = {
  0: "上",
  1: "右",
  2: "下",
  3: "左",
};

function turnActionText(
  piece: SenkaiPiece | null,
  options: {
    lockedAfterRotate: boolean;
    edgeStuck: boolean;
    canRotate: boolean;
  }
): string {
  if (!piece) return "駒を選んでください。";
  const name = pieceLabel(piece.type);
  if (options.lockedAfterRotate) {
    return piece.type === "scout"
      ? `${name}：同じ駒で移動`
      : `${name}：同じ駒で移動または射撃`;
  }
  if (options.edgeStuck) {
    return `${name}：壁際の救済旋回（180°のみ・手番終了）`;
  }
  if (piece.type === "command") {
    return `${name}：移動`;
  }
  if (piece.type === "scout") {
    return options.canRotate
      ? `${name}：移動、または旋回`
      : `${name}：移動`;
  }
  return options.canRotate
    ? `${name}：移動・射撃、または旋回`
    : `${name}：移動または射撃`;
}

/** 選択中駒マス内に置く旋回タップ領域（その向きの辺中央） */
const ROTATE_HIT: Record<Facing, string> = {
  0: "left-1/2 top-0.5 -translate-x-1/2",
  1: "right-0.5 top-1/2 -translate-y-1/2",
  2: "left-1/2 bottom-0.5 -translate-x-1/2",
  3: "left-0.5 top-1/2 -translate-y-1/2",
};

/** 駒の向きに対する右前（forwardDiagonals の右側） */
const ROTATE_TOKEN_CORNER: Record<Facing, string> = {
  0: "right-0 top-0",
  1: "right-0 bottom-0",
  2: "left-0 bottom-0",
  3: "left-0 top-0",
};

function RotateFacingIcon({ facing }: { facing: Facing }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      aria-hidden
    >
      <g transform={`rotate(${FACING_DEG[facing]} 12 12)`}>
        <path
          d="M12 5v12M12 5l-4.25 4.5M12 5l4.25 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

const PIECE_TOKEN_SRC: Record<SenkaiPiece["type"], string> = {
  light: "/games/senkai-senki/senkai-light-token.png",
  heavy: "/games/senkai-senki/senkai-heavy-token.png",
  scout: "/games/senkai-senki/senkai-scout-token.png",
  command: "/games/senkai-senki/senkai-command-token.png",
};

/** トークン画像は facing 0 で上向き（盤面の row 減少方向）。指揮車は向きなし */
function PieceTokenImage({
  fill,
  facing,
  type,
  turn,
}: {
  fill: string;
  facing: Facing;
  type: SenkaiPiece["type"];
  turn?: CSSProperties;
}) {
  const src = PIECE_TOKEN_SRC[type];
  const rotate = type === "command" ? 0 : FACING_DEG[facing];
  const maskStyle = {
    backgroundColor: fill,
    WebkitMaskImage: `url(${src})`,
    maskImage: `url(${src})`,
    WebkitMaskSize: "contain",
    maskSize: "contain",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
  } as const;

  return (
    <div
      className="relative flex h-full w-full min-h-[2.35rem] min-w-[2.35rem] max-h-11 max-w-11 items-center justify-center sm:max-h-12 sm:max-w-12"
      aria-hidden
    >
      <div
        className="ss-anim h-[108%] w-[108%] max-h-[2.75rem] max-w-[2.75rem] sm:max-h-[3rem] sm:max-w-[3rem]"
        style={{
          ...maskStyle,
          transform: `rotate(${rotate}deg)`,
          filter: "drop-shadow(0 1px 1px rgb(0 0 0 / 0.45))",
          ...turn,
        }}
      />
    </div>
  );
}

function RotateTokenBadge({
  owner,
  facing,
  boardFlipped,
}: {
  owner: SenkaiPiece["owner"];
  facing: Facing;
  boardFlipped?: boolean;
}) {
  const { fill } = getPlayerTurnStyle(owner);
  const corner = visualFacing(facing, Boolean(boardFlipped));
  return (
    <span
      className={[
        "pointer-events-none absolute z-10 flex h-4 w-4 items-center justify-center rounded-sm",
        ROTATE_TOKEN_CORNER[corner],
      ].join(" ")}
      style={{
        color: fill,
        border: `1.5px solid ${fill}`,
        backgroundColor: "rgb(15 23 42 / 0.92)",
        fontSize: "13px",
        fontWeight: 700,
        lineHeight: 1,
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        boxShadow: `0 0 4px ${fill}99`,
      }}
      title="旋回権あり"
      aria-hidden
    >
      ↻
    </span>
  );
}

function PieceGlyph({
  piece,
  turn,
  boardFlipped,
}: {
  piece: SenkaiPiece;
  turn?: CSSProperties;
  boardFlipped?: boolean;
}) {
  const { fill } = getPlayerTurnStyle(piece.owner);
  return (
    <PieceTokenImage
      fill={fill}
      facing={visualFacing(piece.facing, Boolean(boardFlipped))}
      type={piece.type}
      turn={turn}
    />
  );
}

/** 行動の効果音（演出の有無にかかわらず鳴らす。タイミングは演出に合わせる） */
function playSenkaiSfx(
  prev: SenkaiState,
  next: SenkaiState,
  action: SenkaiAction,
  commandLost: boolean
) {
  const destroyed = Object.keys(prev.pieces).filter((id) => !next.pieces[Number(id)]).length;
  if (action.kind === "rotate") {
    playSfx("select", { volume: 0.8 });
    return;
  }
  if (action.kind === "move") {
    playSfx("slide");
    if (destroyed > 0) {
      const at = Math.round(SLIDE_MS * 0.85);
      playSfx(commandLost ? "explosion" : "crumble", { delayMs: at });
    }
    return;
  }
  playSfx("cannon");
  if (destroyed > 0) {
    playSfx(commandLost ? "explosion" : "crumble", { delayMs: SHOT_TRAVEL_MS });
  }
}

function coreFromOnlineState(
  onlineState: SenkaiSenkiOnlineState | null
): SenkaiState | null {
  if (!onlineState) return null;
  const { phase: _phase, ...core } = onlineState;
  return core;
}

export function SenkaiSenkiGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("senkai-senki");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [state, setState] = useState<SenkaiState>(() => initialSenkaiSenki());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const stateRef = useRef(state);
  const boardRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const fxSeq = useRef(0);
  const [fx, setFx] = useState<SenkaiFx | null>(null);
  const [wreckCell, setWreckCell] = useState<number | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const reducedRef = useRef(reducedMotion);

  const isOnlinePlay =
    online.phase === "playing" || online.phase === "finished";
  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as SenkaiSenkiOnlineState | null;
  const activeState: SenkaiState =
    isOnline && onlineState
      ? (coreFromOnlineState(onlineState) ?? state)
      : state;

  const activePhase: LocalPhase | "playing" | "game-over" =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase;

  const {
    matchKind,
    cpuDifficulty,
    setCpuDifficulty,
    humanTurn: localCpuHumanTurn,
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
    turnPlayer: activeState.current,
  });

  const localSnapshotRef = useStateRef(state);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    if (
      online.room?.code &&
      (online.phase === "waiting" || online.phase === "playing")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    }
  }, [online.room?.code, online.phase, setPlayMode]);

  useEffect(() => {
    if (!isOnline || !onlineState) return;
    if (onlineState.lockedAfterRotate !== null) {
      setSelectedId(onlineState.lockedAfterRotate);
    }
  }, [isOnline, onlineState, onlineState?.lockedAfterRotate]);

  /** 行動を適用し、前後の state の差から演出を出す（ローカル・CPU） */
  const commitAction = useCallback(
    (prev: SenkaiState, pieceId: number, action: SenkaiAction) => {
      const next = applySenkaiAction(prev, pieceId, action);
      if (!next) return null;
      const commandLost = Object.entries(prev.pieces).find(
        ([id, p]) => p.type === "command" && !next.pieces[Number(id)]
      );
      if (commandLost) {
        setWreckCell(prev.cells.findIndex((c) => c === Number(commandLost[0])));
      }
      playSenkaiSfx(prev, next, action, Boolean(commandLost));
      if (!reducedRef.current) {
        const geom = measureBoard(boardRef.current, cellRefs.current);
        if (geom) {
          fxSeq.current += 1;
          setFx(buildSenkaiFx(fxSeq.current, prev, pieceId, action, next, geom));
        }
      }
      setState(next);
      setSelectedId(next.lockedAfterRotate);
      setNotice(null);
      if (next.gameOver) setLocalPhase("game-over");
      return next;
    },
    []
  );

  useEffect(() => {
    if (!fx) return;
    const t = window.setTimeout(
      () => setFx((cur) => (cur?.id === fx.id ? null : cur)),
      fx.finale ? FINALE_CLEAR_MS : FX_CLEAR_MS
    );
    return () => window.clearTimeout(t);
  }, [fx]);

  useEffect(() => {
    const board = boardRef.current;
    if (!fx || !board) return;
    if (fx.kind !== "ram" && !fx.finale) return;
    const amp = fx.finale ? 6 : 3.5;
    const anim = board.animate(
      [
        { transform: "translate(0, 0)" },
        { transform: `translate(${-amp}px, ${amp * 0.4}px)` },
        { transform: `translate(${amp * 0.8}px, ${-amp * 0.5}px)` },
        { transform: `translate(${-amp * 0.5}px, ${amp * 0.3}px)` },
        { transform: `translate(${amp * 0.25}px, 0)` },
        { transform: "translate(0, 0)" },
      ],
      {
        duration: fx.finale ? 520 : 340,
        delay: impactDelay(fx),
        easing: "ease-out",
      }
    );
    return () => anim.cancel();
  }, [fx]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      prepareLocalStart(kind);
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setState({ ...initialSenkaiSenki(), current: starter });
      setSelectedId(null);
      setNotice(null);
      setFx(null);
      setWreckCell(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
  );

  const applyCpuSenkai = useCallback(
    (
      snapshot: SenkaiState,
      move: { pieceId: number; action: SenkaiAction }
    ) => {
      if (localPhase !== "playing") return;
      commitAction(snapshot, move.pieceId, move.action);
    },
    [localPhase, commitAction]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) => chooseMove(snapshot, difficulty),
    applyMove: applyCpuSenkai,
    canActOnSnapshot: (snapshot) =>
      snapshot.current === cpuSeat && !snapshot.gameOver,
  });

  const canAct = isOnline
    ? online.isMyTurn
    : localCpuHumanTurn && !cpuThinking;

  const actingPieceId = activeState.lockedAfterRotate ?? selectedId;

  const selectedPiece =
    actingPieceId !== null ? activeState.pieces[actingPieceId] ?? null : null;

  const moveTargets = useMemo(() => {
    if (
      actingPieceId === null ||
      activePhase !== "playing" ||
      activeState.gameOver
    ) {
      return [];
    }
    return legalMovesForPiece(activeState, actingPieceId);
  }, [actingPieceId, activePhase, activeState]);

  const shootIdx = useMemo(() => {
    if (actingPieceId === null || activePhase !== "playing") return null;
    return shootTarget(activeState, actingPieceId);
  }, [actingPieceId, activePhase, activeState]);

  const rotateOptions = useMemo(() => {
    if (actingPieceId === null) return [];
    return legalRotationFacings(activeState, actingPieceId);
  }, [actingPieceId, activeState]);

  const showRotateControls = Boolean(
    activeState.lockedAfterRotate === null &&
      selectedPiece &&
      actingPieceId !== null &&
      selectedPiece.id === actingPieceId &&
      rotateOptions.length > 0 &&
      canAct
  );

  const apply = useCallback(
    (pieceId: number, action: SenkaiAction) => {
      if (isOnline) {
        void online.handleMove({ type: "senkai-senki", pieceId, action });
        setNotice(null);
        if (action.kind !== "rotate") {
          setSelectedId(null);
        }
        return true;
      }
      return commitAction(state, pieceId, action) !== null;
    },
    [isOnline, online, state, commitAction]
  );

  const mySeat = isOnline ? online.mySeat : activeState.current;
  const currentPlayer = activeState.current;

  const onCell = useCallback(
    (index: number) => {
      if (activePhase !== "playing" || activeState.gameOver || !canAct) return;
      if (isOnline && activeState.current !== mySeat) return;

      const occupant = activeState.cells[index];
      const piece = occupant !== null ? activeState.pieces[occupant] : null;
      const actingId = activeState.lockedAfterRotate ?? selectedId;

      if (activeState.lockedAfterRotate !== null) {
        if (
          piece &&
          piece.owner === currentPlayer &&
          piece.id !== activeState.lockedAfterRotate
        ) {
          setNotice("旋回後は同じ駒で移動または射撃してください。");
          playSfx("error");
          return;
        }
        if (selectedId !== activeState.lockedAfterRotate) {
          setSelectedId(activeState.lockedAfterRotate);
        }
      } else if (selectedId === null) {
        if (!piece || piece.owner !== currentPlayer) {
          setNotice(piece ? "自分の駒を選んでください。" : "空のマスです。");
          if (piece) playSfx("error");
          return;
        }
        setSelectedId(occupant);
        setNotice(null);
        return;
      }

      if (actingId !== null && piece && piece.id === actingId) {
        if (activeState.lockedAfterRotate === actingId) {
          setNotice("旋回後は同じ駒で移動または射撃してください。");
          playSfx("error");
          return;
        }
        setSelectedId(null);
        return;
      }

      if (actingId === null) return;

      if (moveTargets.includes(index)) {
        if (!apply(actingId, { kind: "move", to: index })) {
          setNotice("その移動はできません。");
          playSfx("error");
        }
        return;
      }

      if (shootIdx === index && shootIdx !== null) {
        if (!apply(actingId, { kind: "shoot" })) {
          setNotice("射撃できません。");
          playSfx("error");
        }
        return;
      }

      if (
        piece &&
        piece.owner === currentPlayer &&
        activeState.lockedAfterRotate === null
      ) {
        setSelectedId(piece.id);
        setNotice(null);
        return;
      }

      setNotice("そこには移動・射撃できません。");
      playSfx("error");
    },
    [
      activePhase,
      activeState,
      canAct,
      isOnline,
      mySeat,
      currentPlayer,
      selectedId,
      moveTargets,
      shootIdx,
      apply,
    ]
  );

  const onRotateArrow = useCallback(
    (facing: Facing) => {
      if (!canAct) return;
      if (selectedId === null) return;
      if (!rotateOptions.includes(facing)) {
        setNotice("その向きには旋回できません。");
        playSfx("error");
        return;
      }
      if (!apply(selectedId, { kind: "rotate", facing })) {
        setNotice("旋回できません。");
        playSfx("error");
      }
    },
    [selectedId, rotateOptions, apply, canAct]
  );

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelectedId(null);
    setNotice(null);
    setFx(null);
    setWreckCell(null);
    setState(initialSenkaiSenki());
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
        title="砲塔戦棋"
        description={SETUP_DESCRIPTION}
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

  const boardFlipped = isOnline && online.mySeat === 1;
  const roomPlayers = isOnline ? online.players : [];
  const isGameOver = activePhase === "game-over" && activeState.winner !== null;
  const boardLocked = isGameOver || !canAct;

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && activeState.winner !== null && activeState.winReason && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={[activeState.winner]}
          winnersLabel={
            isOnline
              ? playWinnersLabel(isOnline, roomPlayers, [activeState.winner])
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
              {winReasonLabel(activeState.winReason)}
            </p>
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={activeState.current}
          playerLabel={localCpuTurnLabel(
            matchKind,
            activeState.current,
            humanSeat,
            playSeatLabel(isOnline, roomPlayers, activeState.current)
          )}
          action={
            cpuThinking
              ? "CPUの手番…"
              : isOnline && !online.isMyTurn
                ? "相手の手番です"
                : turnActionText(selectedPiece, {
                    lockedAfterRotate: activeState.lockedAfterRotate !== null,
                    edgeStuck:
                      actingPieceId !== null &&
                      isEdgeStuck(activeState, actingPieceId),
                    canRotate: rotateOptions.length > 0,
                  })
          }
          notice={canAct ? (notice ?? undefined) : undefined}
          subtitleLines={2}
        />
      )}

      <style>{SENKAI_FX_CSS}</style>
      <div
        ref={boardRef}
        data-board
        className={boardFrameClass(
          "space",
          "w-full max-w-sm p-2 sm:max-w-md sm:p-2.5"
        )}
        aria-label="砲塔戦棋の盤面"
      >
        <div
          className={[
            "relative grid w-full gap-1",
            boardFlipped ? "rotate-180" : "",
          ].join(" ")}
          style={{ gridTemplateColumns: `repeat(${SS_COLS}, minmax(0, 1fr))` }}
        >
          {activeState.cells.map((cellId, index) => {
            const piece = cellId !== null ? activeState.pieces[cellId] : null;
            const isMove = moveTargets.includes(index);
            const isShoot = shootIdx === index;
            const isSelected =
              cellId !== null &&
              actingPieceId !== null &&
              cellId === actingPieceId;
            const { row } = ssCoord(index);
            const isCenterRow = row === 2;

            return (
              <button
                key={index}
                ref={(el) => {
                  cellRefs.current[index] = el;
                }}
                type="button"
                disabled={boardLocked}
                onClick={() => onCell(index)}
                className={[
                  "relative flex aspect-square items-center justify-center rounded-md border shadow-[inset_0_2px_4px_rgba(0,0,0,0.45)]",
                  CELL_HOVER_CLASS,
                  CELL_FOCUS_CLASS,
                  isCenterRow
                    ? "bg-gradient-to-br from-indigo-900/50 to-indigo-950/60"
                    : "bg-gradient-to-br from-surface-overlay to-surface-raised",
                  "border-surface-border/70",
                  isSelected ? SELECTED_RING_CLASS : "",
                  isMove && !isShoot
                    ? "ring-2 ring-emerald-500/80 bg-emerald-950/40"
                    : "",
                  isShoot ? "ring-2 ring-orange-500 bg-orange-950/50" : "",
                  showRotateControls && isSelected
                    ? "ring-2 ring-amber-400/70"
                    : "",
                ].join(" ")}
              >
                <span
                  className={`contents ${boardFlipped ? "[&>*]:rotate-180" : ""}`}
                >
                  {wreckCell === index ? <CommandWreck /> : null}
                  {!piece && isMove && !isShoot ? (
                    <span
                      className={`${LEGAL_DOT_CLASS} h-[22%] w-[22%] bg-emerald-300/90`}
                      aria-hidden
                    />
                  ) : null}
                  {piece ? (
                    <>
                      <span
                        key={
                          fx && fx.actor.id === piece.id ? `fx${fx.id}` : "still"
                        }
                        className="ss-anim pointer-events-none absolute inset-0 flex items-center justify-center"
                        style={actorWrapperStyle(fx, piece.id)}
                      >
                        <PieceGlyph
                          piece={piece}
                          turn={turnStyle(fx, piece)}
                          boardFlipped={boardFlipped}
                        />
                        {piece.rotateToken && pieceHasFacing(piece.type) ? (
                          <RotateTokenBadge
                            owner={piece.owner}
                            facing={piece.facing}
                            boardFlipped={boardFlipped}
                          />
                        ) : null}
                      </span>
                      {showRotateControls && isSelected
                        ? rotateOptions.map((facing) => {
                            const showFacing = visualFacing(facing, boardFlipped);
                            return (
                              <button
                                key={facing}
                                type="button"
                                disabled={boardLocked}
                                aria-label={`${FACING_LABEL[facing]}向きへ旋回`}
                                className={[
                                  "absolute z-20 flex h-6 w-6 items-center justify-center rounded-md border border-amber-400/80 bg-amber-950/90 text-amber-200 shadow-md hover:bg-amber-900",
                                  ROTATE_HIT[showFacing],
                                ].join(" ")}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRotateArrow(facing);
                                }}
                              >
                                <RotateFacingIcon facing={showFacing} />
                              </button>
                            );
                          })
                        : null}
                    </>
                  ) : null}
                </span>
              </button>
            );
          })}
          {fx ? <SenkaiFxOverlay key={fx.id} fx={fx} /> : null}
        </div>
      </div>

      <p className="text-center text-xs text-fg-subtle">
        緑＝移動・体当たり · 橙＝射撃 · 縁の矢印＝旋回 · 色付き↻＝旋回権
        {boardFlipped ? " · 自分側を手前に表示" : ""}
      </p>
    </div>
  );
}

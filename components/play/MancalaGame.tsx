"use client";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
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
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { winnerIndices } from "@/lib/game-engine";
import type { MancalaState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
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
import { chooseMancalaMove } from "@/lib/play/ai/mancala";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  inferMancalaSourcePit,
  initialMancala,
  isMancalaPit,
  mancalaSowFrames,
  sowMancala,
  type Player,
} from "@/lib/play/mancala";

type LocalPhase = "setup" | "playing" | "game-over";

const P1_PITS = [0, 1, 2, 3, 4, 5];
const P2_PITS = [12, 11, 10, 9, 8, 7];
const SOW_STEP_MS = 280;

const SETUP_DESCRIPTION =
  "自分の穴の石を反時計回りにまきます。最後がゴールならもう一度、自分側の空き穴なら向かいの石も取れます。";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findIncreasedPit(prev: number[], curr: number[]): number {
  for (let i = 0; i < prev.length; i++) {
    if (curr[i] > prev[i]) return i;
  }
  return -1;
}

function pitsEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** ローカル同様、まきアニメ後に適用する終盤面（取り・残石集計・終局を含む） */
function onlineSowFinalPits(
  beforePits: number[],
  player: Player,
  pit: number,
  frames: number[][],
  serverPits: number[] | undefined
): number[] {
  const result = sowMancala(beforePits, player, pit);
  if (result) return result.pits;
  return serverPits ?? frames[frames.length - 1] ?? beforePits;
}

async function animateSowFrames(
  frames: number[][],
  onFrame: (pits: number[], pulseIndex: number | null) => void
): Promise<void> {
  if (frames.length === 0) return;
  onFrame(frames[0], null);
  for (let i = 1; i < frames.length; i++) {
    await sleep(SOW_STEP_MS);
    onFrame(frames[i], findIncreasedPit(frames[i - 1], frames[i]));
  }
  await sleep(120);
  onFrame(frames[frames.length - 1], null);
}

export function MancalaGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("mancala");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [pits, setPits] = useState<number[]>(initialMancala);
  const [animatedPits, setAnimatedPits] = useState<number[]>(initialMancala);
  const [current, setCurrent] = useState<Player>(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [pulseIndex, setPulseIndex] = useState<number | null>(null);

  const [onlineBoardPits, setOnlineBoardPits] = useState<number[]>(
    initialMancala()
  );
  const [onlineAnimPits, setOnlineAnimPits] = useState<number[] | null>(null);
  const [sowingPlayer, setSowingPlayer] = useState<Player | null>(null);

  const displayPitsRef = useRef<number[]>(initialMancala());
  const onlineBoardPitsRef = useRef(onlineBoardPits);
  const lastVersionRef = useRef<number | null>(null);
  const ownMoveAnimatingRef = useRef(false);
  const onlineStateRef = useRef<MancalaState | null>(null);
  const opponentAnimTokenRef = useRef(0);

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

  const localSnapshotRef = useStateRef({ pits, current });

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
      const initial = initialMancala();
      setPits(initial);
      setAnimatedPits(initial);
      setCurrent(0);
      setNotice(null);
      setPulseIndex(null);
      setIsAnimating(false);
      setLocalPhase("playing");
    },
    [recordLocalPlay, prepareLocalStart]
  );

  const applyCpuMancala = useCallback(
    (snapshot: { pits: number[]; current: Player }, move: { pit: number }) => {
      if (localPhase !== "playing" || isAnimating) return;
      const result = sowMancala(snapshot.pits, snapshot.current, move.pit);
      if (!result) return;
      setPits(result.pits);
      setAnimatedPits(result.pits);
      setPulseIndex(null);
      if (result.over) {
        setLocalPhase("game-over");
        setNotice(null);
        return;
      }
      if (result.extraTurn) {
        setNotice("最後の石が自分のゴールに入ったので、もう一度");
        return;
      }
      setNotice(result.captured ? "向かいの石を取りました" : null);
      setCurrent(snapshot.current === 0 ? 1 : 0);
    },
    [localPhase, isAnimating]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking && !isAnimating,
    difficulty: cpuDifficulty,
    state: { pits, current },
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseMancalaMove(snapshot.pits, snapshot.current, difficulty, cpuSeat),
    applyMove: applyCpuMancala,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as MancalaState | null;

  useEffect(() => {
    onlineStateRef.current = onlineState;
  }, [onlineState]);

  useEffect(() => {
    onlineBoardPitsRef.current = onlineBoardPits;
  }, [onlineBoardPits]);

  const syncOnlineBoardPits = useCallback((pits: number[]) => {
    displayPitsRef.current = pits;
    setOnlineBoardPits(pits);
  }, []);

  const finalizeOnlineSow = useCallback(
    (finalPits: number[]) => {
      displayPitsRef.current = finalPits;
      flushSync(() => {
        setOnlineBoardPits(finalPits);
        setOnlineAnimPits(null);
        setIsAnimating(false);
        setPulseIndex(null);
        setSowingPlayer(null);
      });
    },
    []
  );

  const runOnlineSowAnimation = useCallback(
    async (beforePits: number[], player: Player, pit: number) => {
      const frames = mancalaSowFrames(beforePits, player, pit);
      if (!frames) return;

      setIsAnimating(true);
      setSowingPlayer(player);
      setPulseIndex(null);

      await animateSowFrames(frames, (frame, pulse) => {
        setOnlineAnimPits(frame);
        setPulseIndex(pulse);
      });

      const latest = onlineStateRef.current;
      const finalPits = onlineSowFinalPits(
        beforePits,
        player,
        pit,
        frames,
        latest?.pits
      );
      finalizeOnlineSow(finalPits);
    },
    [finalizeOnlineSow]
  );

  useEffect(() => {
    if (!isOnline) return;
    const state = onlineStateRef.current;
    if (!state) return;

    const v = online.version;
    const prevV = lastVersionRef.current;

    if (prevV === null) {
      lastVersionRef.current = v;
      startTransition(() => {
        syncOnlineBoardPits(state.pits);
      });
      return;
    }

    if (v === prevV) return;

    if (ownMoveAnimatingRef.current) {
      lastVersionRef.current = v;
      return;
    }

    lastVersionRef.current = v;

    const move = state.lastMove;
    if (!move) {
      startTransition(() => {
        syncOnlineBoardPits(state.pits);
      });
      return;
    }

    const prevPits = onlineBoardPitsRef.current;
    const player = move.seat as Player;
    const pit =
      move.pit ??
      inferMancalaSourcePit(prevPits, state.pits, player) ??
      undefined;

    if (pit === undefined || !isMancalaPit(player, pit)) {
      startTransition(() => {
        syncOnlineBoardPits(state.pits);
      });
      return;
    }

    const token = ++opponentAnimTokenRef.current;
    void runOnlineSowAnimation(prevPits, player, pit).then(() => {
      if (opponentAnimTokenRef.current !== token) return;
    });
  }, [isOnline, online.version, runOnlineSowAnimation, syncOnlineBoardPits]);

  useEffect(() => {
    if (!isOnline || online.phase === "idle") {
      lastVersionRef.current = null;
      ownMoveAnimatingRef.current = false;
    }
  }, [isOnline, online.phase]);

  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const onlineBoardPendingSync =
    isOnline &&
    onlineState != null &&
    onlineAnimPits === null &&
    !pitsEqual(onlineBoardPits, onlineState.pits);

  const pendingSowSeat: Player | null =
    onlineBoardPendingSync && onlineState.lastMove
      ? (onlineState.lastMove.seat as Player)
      : null;

  const pendingExtraTurnNotice =
    isOnline &&
    onlineState != null &&
    onlineBoardPendingSync &&
    onlineState.notice?.includes("もう一度") &&
    onlineState.lastMove != null &&
    onlineState.current === onlineState.lastMove.seat;

  const onlineSowVisual =
    isAnimating ||
    sowingPlayer !== null ||
    pendingSowSeat !== null ||
    pendingExtraTurnNotice;

  const bannerCurrent: Player =
    sowingPlayer ??
    pendingSowSeat ??
    (isOnline && onlineState ? (onlineState.current as Player) : current);

  const activeNotice =
    isOnline && onlineState
      ? onlineSowVisual
        ? null
        : localizePlayerNotice(onlineState.notice, online.players)
      : notice;

  const playPit = useCallback(
    async (index: number) => {
      if (isOnline) {
        if (
          !online.isMyTurn ||
          activePhase !== "playing" ||
          isAnimating ||
          online.mySeat < 0
        ) {
          return;
        }

        const beforePits = onlineBoardPits;
        const player = online.mySeat as Player;
        const frames = mancalaSowFrames(beforePits, player, index);
        if (!frames) return;

        ownMoveAnimatingRef.current = true;
        online.handleMove({ type: "mancala", pit: index });

        setIsAnimating(true);
        setSowingPlayer(player);
        setPulseIndex(null);

        await animateSowFrames(frames, (frame, pulse) => {
          setOnlineAnimPits(frame);
          setPulseIndex(pulse);
        });

        const latest = onlineStateRef.current;
        const finalPits = onlineSowFinalPits(
          beforePits,
          player,
          index,
          frames,
          latest?.pits
        );
        finalizeOnlineSow(finalPits);
        ownMoveAnimatingRef.current = false;
        return;
      }

      if (localPhase !== "playing" || isAnimating) return;

      const frames = mancalaSowFrames(pits, current, index);
      const result = sowMancala(pits, current, index);
      if (!frames || !result) return;

      setIsAnimating(true);
      setNotice(null);
      setAnimatedPits(frames[0]);

      for (let i = 1; i < frames.length; i++) {
        await sleep(SOW_STEP_MS);
        setAnimatedPits(frames[i]);
        setPulseIndex(findIncreasedPit(frames[i - 1], frames[i]));
      }

      await sleep(120);
      setPulseIndex(null);
      setPits(result.pits);

      if (result.over) {
        setLocalPhase("game-over");
        setNotice(null);
        setIsAnimating(false);
        return;
      }

      if (result.extraTurn) {
        setNotice("最後の石が自分のゴールに入ったので、もう一度");
        setIsAnimating(false);
        return;
      }

      setNotice(result.captured ? "向かいの石を取りました" : null);
      setCurrent(current === 0 ? 1 : 0);
      setIsAnimating(false);
    },
    [
      isOnline,
      online,
      activePhase,
      localPhase,
      pits,
      current,
      isAnimating,
      onlineBoardPits,
      finalizeOnlineSow,
    ]
  );

  const winners = useMemo(() => {
    if (activePhase !== "game-over") return null;
    if (isOnline && onlineState) {
      if (onlineState.winner === "draw") return [0, 1];
      if (onlineState.winner !== null) return [onlineState.winner];
      return null;
    }
    return winnerIndices([pits[6], pits[13]]);
  }, [activePhase, isOnline, onlineState, pits]);

  const roomPlayers = isOnline ? online.players : [];

  const { reset: resetOnline } = online;
  const leaveToSetup = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") ||
    online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, leaveToSetup);

  const serverGameOver = activePhase === "game-over" && winners !== null;
  const isGameOver = serverGameOver && !(isOnline && onlineSowVisual);
  const showTurnBanner = !serverGameOver || (isOnline && onlineSowVisual);
  const canPlayLocal =
    localPhase === "playing" && !isAnimating && humanTurn && !cpuThinking;
  const canPlayOnline =
    isOnline &&
    online.isMyTurn &&
    activePhase === "playing" &&
    !onlineSowVisual;
  const canPlay = isOnline ? canPlayOnline : canPlayLocal;

  const displayPits = isOnline
    ? onlineAnimPits ?? onlineBoardPits
    : isAnimating
      ? animatedPits
      : pits;
  const logicPits = isOnline ? onlineBoardPits : pits;

  const showTurnAction =
    isOnline &&
    !onlineSowVisual &&
    !online.isMyTurn &&
    activePhase === "playing";

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    leaveToSetup
  );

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
        title="マンカラ・カラハ"
        description={SETUP_DESCRIPTION}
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

  return (
    <div className={PLAY_STACK_CLASS}>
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
          details={
            <ul className="space-y-1 text-fg-muted">
              <li>
                {isOnline
                  ? formatSeatLabel(roomPlayers, 0)
                  : "プレイヤー1"}
                のゴール：{displayPits[6]}個
              </li>
              <li>
                {isOnline
                  ? formatSeatLabel(roomPlayers, 1)
                  : "プレイヤー2"}
                のゴール：{displayPits[13]}個
              </li>
            </ul>
          }
        />
      )}

      {showTurnBanner && (
        <TurnBanner
          playerIndex={bannerCurrent}
          playerLabel={localCpuTurnLabel(matchKind, bannerCurrent, humanSeat,
            formatSeatLabel(roomPlayers, bannerCurrent)
          )}
          notice={activeNotice ?? undefined}
          action={
            cpuThinking
              ? "CPUの手番…"
              : showTurnAction
                ? "相手の手番です"
                : undefined
          }
        />
      )}

      <div data-board className={boardFrameClass("wood", "grid max-w-xl grid-cols-8 gap-1.5 p-2 sm:gap-2 sm:p-3")}>
        <Store
          count={displayPits[13]}
          label={
            isOnline ? `${formatSeatLabel(roomPlayers, 1)} ゴール` : "P2 ゴール"
          }
          playerIndex={1}
          active={bannerCurrent === 1}
          pulsing={pulseIndex === 13}
        />
        {P2_PITS.map((pitIndex) => (
          <PitButton
            key={pitIndex}
            count={displayPits[pitIndex]}
            label="P2 穴"
            playerIndex={1}
            playable={
              canPlay &&
              (isOnline ? online.mySeat === 1 : bannerCurrent === 1) &&
              isMancalaPit(1, pitIndex) &&
              logicPits[pitIndex] > 0
            }
            pulsing={pulseIndex === pitIndex}
            onClick={() => playPit(pitIndex)}
          />
        ))}
        <Store
          count={displayPits[6]}
          label={
            isOnline ? `${formatSeatLabel(roomPlayers, 0)} ゴール` : "P1 ゴール"
          }
          playerIndex={0}
          active={bannerCurrent === 0}
          pulsing={pulseIndex === 6}
        />
        {P1_PITS.map((pitIndex) => (
          <PitButton
            key={pitIndex}
            count={displayPits[pitIndex]}
            label="P1 穴"
            playerIndex={0}
            playable={
              canPlay &&
              (isOnline ? online.mySeat === 0 : bannerCurrent === 0) &&
              isMancalaPit(0, pitIndex) &&
              logicPits[pitIndex] > 0
            }
            pulsing={pulseIndex === pitIndex}
            onClick={() => playPit(pitIndex)}
          />
        ))}
      </div>
    </div>
  );
}

function Store({
  count,
  label,
  playerIndex,
  active,
  pulsing,
}: {
  count: number;
  label: string;
  playerIndex: number;
  active: boolean;
  pulsing: boolean;
}) {
  const style = getPlayerTurnStyle(playerIndex);
  return (
    <div
      className={`row-span-2 flex min-h-28 flex-col items-center justify-between gap-1 rounded-full border bg-[#2a160a]/70 px-1 py-3 text-lg font-semibold shadow-[inset_0_4px_10px_rgba(0,0,0,0.6)] transition duration-150 motion-reduce:transition-none sm:min-h-32 ${
        pulsing ? "ring-2 ring-amber-300/80 brightness-125" : ""
      } ${active ? style.sectionBorder : "border-black/30"}`}
    >
      <span className="text-center text-[10px] font-medium leading-tight text-amber-100/70">
        {label}
      </span>
      <Seeds count={count} max={14} />
      <span className={`text-2xl tabular-nums ${active ? style.label : "text-amber-50"}`}>{count}</span>
    </div>
  );
}

function PitButton({
  count,
  label,
  playerIndex,
  playable,
  pulsing,
  onClick,
}: {
  count: number;
  label: string;
  playerIndex: number;
  playable: boolean;
  pulsing: boolean;
  onClick: () => void;
}) {
  const style = getPlayerTurnStyle(playerIndex);
  return (
    <button
      type="button"
      disabled={!playable}
      onClick={onClick}
      aria-label={`${label} ${count}個`}
      className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-full border bg-[#2a160a]/70 text-base font-semibold shadow-[inset_0_4px_10px_rgba(0,0,0,0.6)] transition duration-150 motion-reduce:transition-none sm:min-h-20 ${CELL_FOCUS_CLASS} ${
        pulsing ? "ring-2 ring-amber-300/80 brightness-125" : ""
      } ${
        playable
          ? `${style.sectionBorder} text-white hover:-translate-y-0.5 hover:bg-[#3b210e]/80 hover:shadow-[inset_0_4px_10px_rgba(0,0,0,0.6),0_0_14px_rgba(255,255,255,0.12)] motion-reduce:hover:translate-y-0`
          : `border-black/30 text-amber-100/70`
      } disabled:cursor-default`}
    >
      <Seeds count={count} max={8} />
      <span className="tabular-nums leading-none">{count}</span>
    </button>
  );
}

/** 穴・ゴールの中の種（多いときは max 個まで描き、数字で補う） */
function Seeds({ count, max }: { count: number; max: number }) {
  const shown = Math.min(count, max);
  return (
    <span
      className="flex min-h-3 max-w-[2.6rem] flex-wrap items-center justify-center gap-[2px] sm:max-w-[3.2rem]"
      aria-hidden
    >
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff7ed_0%,#fbbf24_55%,#92400e_100%)] shadow-[0_1px_1px_rgba(0,0,0,0.5)] sm:h-2 sm:w-2"
        />
      ))}
    </span>
  );
}

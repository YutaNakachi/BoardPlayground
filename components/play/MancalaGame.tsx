"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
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
import {
  localSeatLabel,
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
import { chooseMancalaMove } from "@/lib/play/ai/mancala";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  inferMancalaSourcePit,
  initialMancala,
  isMancalaPit,
  mancalaOpposite,
  mancalaSowFrames,
  sowMancala,
  type Player,
} from "@/lib/play/mancala";
import { playSfx } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

const P1_PITS = [0, 1, 2, 3, 4, 5];
const P2_PITS = [12, 11, 10, 9, 8, 7];
const SOW_STEP_MS = 280;

const SETUP_DESCRIPTION =
  "自分の穴の石を反時計回りにまきます。最後の石が自分のゴールに入ると、もう一度まけます。自分の空き穴に入り、真向かいにも石があれば、両方の石を取れます。";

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
  onFrame: (pits: number[], pulseIndex: number | null) => void,
  fly: (sources: number[], destination: number, duration: number) => void,
  source: number,
  player: Player,
  captured: boolean,
  signal: AbortSignal
): Promise<boolean> {
  if (frames.length === 0 || signal.aborted) return false;
  const last = frames[frames.length - 1];
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    onFrame(last, null);
    playSfx("seed-drop");
    return true;
  }
  onFrame(frames[0], null);
  playSfx("card-pick", { volume: 0.7 });
  let from = source;
  for (let i = 1; i < frames.length; i++) {
    const to = findIncreasedPit(frames[i - 1], frames[i]);
    fly([from], to, SOW_STEP_MS);
    await sleep(SOW_STEP_MS);
    if (signal.aborted) return false;
    onFrame(frames[i], to);
    // 1粒ずつ落ちる音（アニメーションと同じ呼び出しなので CPU・オンライン相手の手でも鳴る）
    playSfx("seed-drop");
    from = to;
  }
  if (captured) {
    const opposite = mancalaOpposite(from);
    const store = player === 0 ? 6 : 13;
    const sources = [from, ...Array<number>(Math.min(10, last[opposite])).fill(opposite)];
    const capturedFrame = last.slice();
    capturedFrame[from] = 0;
    capturedFrame[opposite] = 0;
    onFrame(capturedFrame, null);
    playSfx("capture");
    fly(sources, store, 420);
    await sleep(420);
    if (signal.aborted) return false;
    const landed = capturedFrame.slice();
    landed[store] += last[from] + last[opposite];
    onFrame(landed, store);
    playSfx("seed-drop");
    playSfx("seed-drop", { delayMs: 60, volume: 0.8 });
    playSfx("seed-drop", { delayMs: 120, volume: 0.6 });
    await sleep(150);
    return !signal.aborted;
  } else {
    await sleep(120);
  }
  if (signal.aborted) return false;
  onFrame(last, null);
  return true;
}

export function MancalaGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("mancala");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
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
  const sowController = useRef<AbortController | null>(null);
  const beginSow = useCallback(() => {
    sowController.current?.abort();
    const controller = new AbortController();
    sowController.current = controller;
    return controller.signal;
  }, []);
  useEffect(() => () => sowController.current?.abort(), []);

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
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setCurrent(starter);
      setNotice(null);
      setPulseIndex(null);
      setIsAnimating(false);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
  );

  const boardRef = useRef<HTMLDivElement>(null);
  const flightId = useRef(0);
  const [flight, setFlight] = useState<{
    id: number; duration: number; x: number; y: number; dx: number; dy: number;
  }[]>([]);
  const fly = useCallback((sources: number[], destination: number, duration: number) => {
    const board = boardRef.current;
    if (!board || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = board.getBoundingClientRect();
    const center = (index: number) => {
      const pit = board.querySelector(`[data-pit="${index}"]`)?.getBoundingClientRect();
      return pit && { x: pit.left + pit.width / 2 - bounds.left, y: pit.top + pit.height / 2 - bounds.top };
    };
    const target = center(destination);
    if (!target) return;
    setFlight(sources.flatMap((index, particle) => {
      const origin = center(index);
      if (!origin) return [];
      const x = origin.x + (sources.length > 1 ? (particle % 4 - 1.5) * 5 : 0);
      const y = origin.y + (sources.length > 1 ? Math.floor(particle / 4) * 5 : 0);
      return [{ id: ++flightId.current, duration, x, y, dx: target.x - x, dy: target.y - y }];
    }));
  }, []);

  const animateLocal = useCallback(async (before: number[], player: Player, index: number) => {
    const frames = mancalaSowFrames(before, player, index);
    const result = sowMancala(before, player, index);
    if (!frames || !result) return;
    setIsAnimating(true);
    setNotice(null);
    const completed = await animateSowFrames(frames, (frame, pulse) => {
      setAnimatedPits(frame);
      setPulseIndex(pulse);
    }, fly, index, player, result.captured, beginSow());
    if (!completed) return;
    setFlight([]);
    setPits(result.pits);
    setPulseIndex(null);
    setIsAnimating(false);
    if (result.over) {
      setLocalPhase("game-over");
    } else if (result.extraTurn) {
      setNotice("最後の石が自分のゴールに入ったので、もう一度");
    } else {
      setNotice(result.captured ? "向かいの石を取りました" : null);
      setCurrent(player === 0 ? 1 : 0);
    }
  }, [beginSow, fly]);

  const applyCpuMancala = useCallback(
    (snapshot: { pits: number[]; current: Player }, move: { pit: number }) => {
      if (localPhase !== "playing" || isAnimating) return;
      void animateLocal(snapshot.pits, snapshot.current, move.pit);
    },
    [localPhase, isAnimating, animateLocal]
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
        setFlight([]);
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

      const completed = await animateSowFrames(frames, (frame, pulse) => {
        setOnlineAnimPits(frame);
        setPulseIndex(pulse);
      }, fly, pit, player, sowMancala(beforePits, player, pit)?.captured ?? false, beginSow());
      if (!completed) return;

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
    [beginSow, finalizeOnlineSow, fly]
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

    void runOnlineSowAnimation(prevPits, player, pit);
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

        const completed = await animateSowFrames(frames, (frame, pulse) => {
          setOnlineAnimPits(frame);
          setPulseIndex(pulse);
        }, fly, index, player, sowMancala(beforePits, player, index)?.captured ?? false, beginSow());
        if (!completed) return;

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

      await animateLocal(pits, current, index);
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
      animateLocal,
      fly,
      beginSow,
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
  useEffect(() => {
    if (!isSetupScreen) return;
    sowController.current?.abort();
    startTransition(() => {
      setIsAnimating(false);
      setSowingPlayer(null);
      setOnlineAnimPits(null);
      setPulseIndex(null);
      setFlight([]);
    });
  }, [isSetupScreen]);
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
        title={en ? "Mancala (Kalah)" : "マンカラ・カラハ"}
        description={en ? "Sow stones counterclockwise. Finish in your store for another turn, or in an empty pit on your side to capture stones opposite." : SETUP_DESCRIPTION}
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

  return (
    <div className={PLAY_STACK_CLASS}>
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
                  : en ? "Pink" : localSeatLabel(0)}
                {en ? ` store: ${displayPits[6]}` : `のゴール：${displayPits[6]}個`}
              </li>
              <li>
                {isOnline
                  ? formatSeatLabel(roomPlayers, 1)
                  : en ? "Blue" : localSeatLabel(1)}
                {en ? ` store: ${displayPits[13]}` : `のゴール：${displayPits[13]}個`}
              </li>
            </ul>
          }
        />
      )}

      {showTurnBanner && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn && !onlineSowVisual : undefined}
          playerIndex={bannerCurrent}
          playerLabel={localCpuTurnLabel(matchKind, bannerCurrent, humanSeat,
          playSeatLabel(isOnline, roomPlayers, bannerCurrent)
        )}
          notice={activeNotice ? (en ? englishLabel(activeNotice) : activeNotice) : undefined}
          action={
            cpuThinking
              ? (en ? "CPU thinking…" : "CPUの手番…")
              : showTurnAction
                ? (en ? "Waiting for opponent" : "相手の手番です")
                : undefined
          }
        />
      )}

      <div ref={boardRef} data-board className={boardFrameClass("wood", "relative grid max-w-xl grid-cols-8 gap-1.5 p-2 sm:gap-2 sm:p-3")}>
        <Store
          count={displayPits[13]}
          label={
            isOnline ? `${formatSeatLabel(roomPlayers, 1)} ${en ? "store" : "ゴール"}` : (en ? "P2 store" : "P2 ゴール")
          }
          playerIndex={1}
          active={bannerCurrent === 1}
          pulsing={pulseIndex === 13}
          bonus={bannerCurrent === 1 && activeNotice?.includes("もう一度") === true}
        />
        {P2_PITS.map((pitIndex) => (
          <PitButton
            key={pitIndex}
            index={pitIndex}
            count={displayPits[pitIndex]}
            label={en ? "P2 pit" : "P2 穴"}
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
            isOnline ? `${formatSeatLabel(roomPlayers, 0)} ${en ? "store" : "ゴール"}` : (en ? "P1 store" : "P1 ゴール")
          }
          playerIndex={0}
          active={bannerCurrent === 0}
          pulsing={pulseIndex === 6}
          bonus={bannerCurrent === 0 && activeNotice?.includes("もう一度") === true}
        />
        {P1_PITS.map((pitIndex) => (
          <PitButton
            key={pitIndex}
            index={pitIndex}
            count={displayPits[pitIndex]}
            label={en ? "P1 pit" : "P1 穴"}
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
        {flight.map(({ id, duration, x, y, dx, dy }) => (
          <span
            key={id}
            aria-hidden
            className="mancala-flight pointer-events-none absolute z-20 h-2.5 w-2.5 rounded-full bg-board-seed shadow-md motion-reduce:hidden"
            style={{
              left: x, top: y,
              "--dx": `${dx}px`, "--dy": `${dy}px`, animationDuration: `${duration}ms`,
            } as CSSProperties}
          />
        ))}
      </div>
      <style jsx>{`
        @media (prefers-reduced-motion: no-preference) {
          .mancala-flight { animation: mancala-flight linear both; }
          :global([data-mancala-bonus]) { animation: mancala-bonus 650ms ease-out 2; }
        }
        @keyframes mancala-flight {
          0% { transform: translate(-50%, -50%) scale(.85); }
          50% { transform: translate(calc(var(--dx) / 2 - 50%), calc(var(--dy) / 2 - 50% - 23px)) scale(1.35); }
          99% { opacity: 1; }
          100% { transform: translate(calc(var(--dx) - 50%), calc(var(--dy) - 50%)) scale(.55); opacity: 0; }
        }
        @keyframes mancala-bonus {
          45% { filter: brightness(1.55); transform: scale(1.04); }
        }
      `}</style>
    </div>
  );
}

function Store({
  count,
  label,
  playerIndex,
  active,
  pulsing,
  bonus,
}: {
  count: number;
  label: string;
  playerIndex: number;
  active: boolean;
  pulsing: boolean;
  bonus: boolean;
}) {
  const style = getPlayerTurnStyle(playerIndex);
  return (
    <div
      data-pit={playerIndex === 0 ? 6 : 13}
      data-mancala-bonus={bonus || undefined}
      className={`row-span-2 flex min-h-28 flex-col items-center justify-between gap-1 rounded-full border bg-board-ink/70 px-1 py-3 text-lg font-semibold shadow-[inset_0_4px_10px_rgba(0,0,0,0.6)] transition duration-150 motion-reduce:transition-none sm:min-h-32 ${
        pulsing || bonus ? "ring-2 ring-amber-300/80 brightness-125" : ""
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
  index,
  count,
  label,
  playerIndex,
  playable,
  pulsing,
  onClick,
}: {
  index: number;
  count: number;
  label: string;
  playerIndex: number;
  playable: boolean;
  pulsing: boolean;
  onClick: () => void;
}) {
  const en = useEnglish();
  const style = getPlayerTurnStyle(playerIndex);
  return (
    <button
      type="button"
      disabled={!playable}
      onClick={onClick}
      data-pit={index}
      aria-label={en ? `${label} ${index + 1}, ${count} stones` : `${label} ${count}個`}
      className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-full border bg-board-ink/70 text-base font-semibold shadow-[inset_0_4px_10px_rgba(0,0,0,0.6)] transition duration-150 motion-reduce:transition-none sm:min-h-20 ${CELL_FOCUS_CLASS} ${
        pulsing ? "ring-2 ring-amber-300/80 brightness-125" : ""
      } ${
        playable
          ? `${style.sectionBorder} text-white hover:-translate-y-0.5 hover:bg-board-wood-dark/80 hover:shadow-[inset_0_4px_10px_rgba(0,0,0,0.6),0_0_14px_rgba(255,255,255,0.12)] motion-reduce:hover:translate-y-0`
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
          className="h-1.5 w-1.5 rounded-full bg-board-seed shadow-[0_1px_1px_rgba(0,0,0,0.5)] sm:h-2 sm:w-2"
        />
      ))}
    </span>
  );
}

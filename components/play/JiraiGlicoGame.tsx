"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { JiraiGlicoMinePicker } from "@/components/play/jirai-glico/JiraiGlicoMinePicker";
import { JiraiGlicoStairs } from "@/components/play/jirai-glico/JiraiGlicoStairs";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { HandoffGate } from "@/components/play/shared/HandoffGate";
import { LocalCpuHumanSeatPicker } from "@/components/play/shared/LocalCpuHumanSeatPicker";
import {
  PlayModeLocalMatchTabs,
  type LocalMatchSetupKind,
} from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  PlaySetupCard,
  PlaySetupSection,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { useLocalCpuMatch, useStateRef } from "@/hooks/useLocalCpuMatch";
import { useSfxUnlock } from "@/hooks/useSfx";
import { cpuThinkDelayMs } from "@/lib/play/cpu/difficulty";
import { chooseHand, chooseMines } from "@/lib/play/jirai-glico/ai";
import {
  GOAL_STEP,
  HAND_LABEL,
  HAND_SHORT,
  HAND_STEPS,
  HANDS,
  MAX_ROUNDS,
  MINE_COUNT,
  initialJiraiGlico,
  resolveJanken,
  withMines,
  type JankenHand,
  type JiraiGlicoState,
  type PlayerId,
} from "@/lib/play/jirai-glico";
import { playSfx, resolveOutcomeSfx } from "@/lib/sfx";

const GAME_DESCRIPTION =
  "青崎有吾の小説『地雷グリコ』に登場する階段のじゃんけん勝負。先に地雷を伏せて置き、勝った手が進む。相手の地雷に止まると下がる。";

type Phase =
  | "setup"
  | "mine-handoff"
  | "mine-place"
  | "duel-handoff"
  | "duel-pick"
  | "reveal"
  | "game-over";

const REASONS = {
  goal: "46段以上に到達しました。",
  limit: `${MAX_ROUNDS}回の勝負で決着がつかず、段の高さで判定しました。`,
} as const;

function playerName(
  seat: PlayerId,
  isCpuMatch: boolean,
  humanSeat: PlayerId
): string {
  if (!isCpuMatch) return `プレイヤー${seat + 1}`;
  return seat === humanSeat ? "あなた" : "CPU";
}

export function JiraiGlicoGame() {
  useSfxUnlock();
  const { playMode, recordLocalPlay, setPlayMode } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("setup");
  const [state, setState] = useState<JiraiGlicoState>(() => initialJiraiGlico());
  const [setupKind, setSetupKind] = useState<LocalMatchSetupKind>("pvp");
  const [activeSeat, setActiveSeat] = useState<PlayerId>(0);
  const [draftMines, setDraftMines] = useState<number[]>([]);
  const [pickedHand, setPickedHand] = useState<JankenHand | null>(null);
  const [committed, setCommitted] = useState<[JankenHand | null, JankenHand | null]>([
    null,
    null,
  ]);
  const [explodeStep, setExplodeStep] = useState<number | null>(null);
  const [highlightStep, setHighlightStep] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | undefined>();
  const revealTimer = useRef<number | null>(null);

  const localActive = phase !== "setup";
  const gameOver = phase === "game-over" || state.result !== null;

  const {
    cpuDifficulty,
    setCpuDifficulty,
    humanSeat,
    setHumanSeat,
    cpuSeat,
    isCpuMatch,
    prepareLocalStart,
  } = useLocalCpuMatch({
    mode: playMode.mode,
    setPlayMode,
    isOnline: false,
    localActive,
    gameOver,
    turnPlayer: activeSeat,
  });

  const stateRef = useStateRef(state);
  const committedRef = useStateRef(committed);

  const clearRevealTimer = useCallback(() => {
    if (revealTimer.current !== null) {
      window.clearTimeout(revealTimer.current);
      revealTimer.current = null;
    }
  }, []);

  const backToSetup = useCallback(() => {
    clearRevealTimer();
    setPhase("setup");
    setState(initialJiraiGlico());
    setDraftMines([]);
    setPickedHand(null);
    setCommitted([null, null]);
    setExplodeStep(null);
    setHighlightStep(null);
    setNotice(undefined);
    setPlayMode({ mode: "local" });
  }, [clearRevealTimer, setPlayMode]);

  usePlaySetupNavigation(phase === "setup", backToSetup);

  useEffect(() => () => clearRevealTimer(), [clearRevealTimer]);

  const beginMinePlacement = useCallback(
    (kind: LocalMatchSetupKind, seatHuman: PlayerId, difficulty: typeof cpuDifficulty) => {
      let next = initialJiraiGlico();
      const cpu = (seatHuman === 0 ? 1 : 0) as PlayerId;
      if (kind === "cpu") {
        next = withMines(next, cpu, chooseMines(difficulty));
      }
      setState(next);
      setDraftMines([]);
      setPickedHand(null);
      setCommitted([null, null]);
      setExplodeStep(null);
      setHighlightStep(null);
      setNotice(undefined);

      if (kind === "cpu") {
        setActiveSeat(seatHuman);
        setPhase("mine-place");
        return;
      }
      setActiveSeat(0);
      setPhase("mine-handoff");
    },
    []
  );

  const startGame = useCallback(() => {
    recordLocalPlay();
    prepareLocalStart(setupKind);
    beginMinePlacement(setupKind, humanSeat, cpuDifficulty);
  }, [
    recordLocalPlay,
    prepareLocalStart,
    setupKind,
    humanSeat,
    cpuDifficulty,
    beginMinePlacement,
  ]);

  const replay = useCallback(() => {
    prepareLocalStart(setupKind);
    beginMinePlacement(setupKind, humanSeat, cpuDifficulty);
  }, [prepareLocalStart, setupKind, humanSeat, cpuDifficulty, beginMinePlacement]);

  const toggleMine = useCallback(
    (step: number) => {
      if (phase !== "mine-place") return;
      playSfx("select");
      setDraftMines((prev) => {
        if (prev.includes(step)) return prev.filter((s) => s !== step);
        if (prev.length >= MINE_COUNT) return prev;
        return [...prev, step].sort((a, b) => a - b);
      });
    },
    [phase]
  );

  const confirmMines = useCallback(() => {
    if (draftMines.length !== MINE_COUNT) return;
    playSfx("card-flip");
    const seat = activeSeat;
    setState((s) => withMines(s, seat, draftMines));
    setDraftMines([]);

    if (isCpuMatch) {
      setActiveSeat(humanSeat);
      setCommitted([null, null]);
      setPickedHand(null);
      setPhase("duel-pick");
      return;
    }

    if (seat === 0) {
      setActiveSeat(1);
      setPhase("mine-handoff");
      return;
    }

    setActiveSeat(0);
    setPhase("duel-handoff");
    setCommitted([null, null]);
    setPickedHand(null);
  }, [draftMines, activeSeat, isCpuMatch, humanSeat]);

  const startDuelPick = useCallback(() => {
    setPickedHand(null);
    setPhase("duel-pick");
  }, []);

  const runReveal = useCallback(
    (hands: [JankenHand, JankenHand], snapshot: JiraiGlicoState) => {
      setPhase("reveal");
      playSfx("reveal");
      const next = resolveJanken(snapshot, hands[0], hands[1]);
      setState(next);
      setCommitted(hands);

      const event = next.lastEvent;
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const afterReveal = () => {
        setCommitted([null, null]);
        setPickedHand(null);
        setExplodeStep(null);
        setHighlightStep(null);

        if (next.result) {
          const outcome = resolveOutcomeSfx({
            winners: next.result.winner === null ? [] : [next.result.winner],
            draw: next.result.winner === null,
            perspectiveSeat: isCpuMatch ? humanSeat : null,
          });
          playSfx(outcome);
          setPhase("game-over");
          return;
        }

        if (event?.winner === null) {
          setNotice("あいこ · やり直し");
          setActiveSeat(isCpuMatch ? humanSeat : 0);
          setPhase(isCpuMatch ? "duel-pick" : "duel-handoff");
          return;
        }

        setNotice(undefined);
        setActiveSeat(isCpuMatch ? humanSeat : 0);
        setPhase(isCpuMatch ? "duel-pick" : "duel-handoff");
      };

      if (event?.hitOpponentMine && event.landedStep !== null) {
        setHighlightStep(event.landedStep);
        setExplodeStep(event.landedStep);
        playSfx("explosion");
        const delay = reduced ? 200 : 900;
        clearRevealTimer();
        revealTimer.current = window.setTimeout(afterReveal, delay);
        return;
      }

      if (event?.winner !== null && event?.landedStep != null) {
        setHighlightStep(event.finalStep);
      }

      const delay = reduced ? 250 : event?.winner === null ? 700 : 1100;
      clearRevealTimer();
      revealTimer.current = window.setTimeout(afterReveal, delay);
    },
    [clearRevealTimer, humanSeat, isCpuMatch]
  );

  const confirmHand = useCallback(() => {
    if (phase !== "duel-pick" || pickedHand === null) return;
    playSfx("card-flip");
    const seat = activeSeat;
    const nextCommitted: [JankenHand | null, JankenHand | null] = [
      ...committed,
    ] as [JankenHand | null, JankenHand | null];
    nextCommitted[seat] = pickedHand;
    setCommitted(nextCommitted);
    setPickedHand(null);

    if (isCpuMatch) {
      return;
    }

    if (seat === 0) {
      setActiveSeat(1);
      setPhase("duel-handoff");
      return;
    }

    if (nextCommitted[0] && nextCommitted[1]) {
      runReveal([nextCommitted[0], nextCommitted[1]], state);
    }
  }, [phase, pickedHand, activeSeat, committed, isCpuMatch, runReveal, state]);

  // CPU：人間が手を確定したら CPU 手を選んで公開
  useEffect(() => {
    if (!isCpuMatch || phase !== "duel-pick") return;
    if (committed[humanSeat] === null) return;
    if (committed[cpuSeat] !== null) return;

    const delay = cpuThinkDelayMs(cpuDifficulty);
    const timer = window.setTimeout(() => {
      const snapshot = stateRef.current;
      if (!snapshot || snapshot.result) return;
      const humanHand = committedRef.current[humanSeat];
      if (!humanHand) return;
      const cpuHand = chooseHand(snapshot, cpuSeat, cpuDifficulty);
      const hands: [JankenHand, JankenHand] = [
        humanSeat === 0 ? humanHand : cpuHand,
        humanSeat === 0 ? cpuHand : humanHand,
      ];
      runReveal(hands, snapshot);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    isCpuMatch,
    phase,
    committed,
    humanSeat,
    cpuSeat,
    cpuDifficulty,
    stateRef,
    committedRef,
    runReveal,
  ]);

  const viewer: PlayerId | null = useMemo(() => {
    if (phase === "mine-handoff" || phase === "duel-handoff" || phase === "reveal") {
      return null;
    }
    if (phase === "game-over") {
      return isCpuMatch ? humanSeat : null;
    }
    return isCpuMatch ? humanSeat : activeSeat;
  }, [phase, isCpuMatch, humanSeat, activeSeat]);

  const ownMines = useMemo(() => {
    if (viewer === null) return [];
    if (phase === "mine-place" && viewer === activeSeat) {
      return draftMines;
    }
    return state.mines[viewer] ?? [];
  }, [viewer, phase, activeSeat, draftMines, state.mines]);

  if (phase === "setup") {
    return (
      <PlaySetupCard title="地雷グリコ" description={GAME_DESCRIPTION}>
        <PlayModeLocalMatchTabs
          kind={setupKind}
          onKindChange={setSetupKind}
          cpuSupported
        />
        {setupKind === "cpu" && (
          <>
            <PlaySetupSection label="CPUの強さ">
              <div className="flex justify-center gap-2">
                {([["easy", "弱"], ["normal", "普通"]] as const).map(
                  ([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={cpuDifficulty === value}
                      className={setupPillClass(cpuDifficulty === value)}
                      onClick={() => setCpuDifficulty(value)}
                    >
                      {label}
                    </button>
                  )
                )}
              </div>
            </PlaySetupSection>
            <LocalCpuHumanSeatPicker
              humanSeat={humanSeat}
              onHumanSeatChange={setHumanSeat}
              labels={{ first: "プレイヤー1", second: "プレイヤー2" }}
            />
          </>
        )}
        <button className="btn-primary btn-lg" type="button" onClick={startGame}>
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  if (phase === "mine-handoff") {
    return (
      <HandoffGate
        eyebrow="地雷配置"
        title={`${playerName(activeSeat, isCpuMatch, humanSeat)}の番です`}
        description="端末を渡したら、地雷を置く準備ができてから開始してください。相手に画面を見せないでください。"
        onContinue={() => {
          setDraftMines([]);
          setPhase("mine-place");
        }}
        continueLabel="配置を開始"
      />
    );
  }

  if (phase === "duel-handoff") {
    return (
      <HandoffGate
        eyebrow={`勝負 ${state.round}/${MAX_ROUNDS} · ${state.positions[0]}段 vs ${state.positions[1]}段`}
        title={`${playerName(activeSeat, isCpuMatch, humanSeat)}の番です`}
        description="端末を渡したら、手を選ぶ準備ができてから開始してください。相手に画面を見せないでください。"
        onContinue={startDuelPick}
        continueLabel="手を選ぶ"
      />
    );
  }

  const label = (seat: PlayerId) => playerName(seat, isCpuMatch, humanSeat);
  const bannerSeat =
    phase === "reveal"
      ? (state.lastEvent?.winner ?? activeSeat)
      : activeSeat;

  let action = "";
  if (phase === "mine-place") {
    action =
      draftMines.length < MINE_COUNT
        ? `地雷を選ぶ（${draftMines.length}/${MINE_COUNT}）`
        : "確定してください";
  } else if (phase === "duel-pick") {
    action =
      isCpuMatch && committed[humanSeat] !== null
        ? "CPUが選択中…"
        : pickedHand
          ? "確定してください"
          : "手を選ぶ";
  } else if (phase === "reveal") {
    action = "公開中…";
  }

  const showStairs =
    phase === "duel-pick" || phase === "reveal" || phase === "game-over";

  return (
    <div className="mx-auto max-w-lg space-y-2 sm:space-y-3">
      {phase === "game-over" && state.result ? (
        <ResultPanel
          variant="inline"
          winners={state.result.winner === null ? [] : [state.result.winner]}
          winnersLabel={
            state.result.winner === null
              ? undefined
              : label(state.result.winner)
          }
          draw={state.result.winner === null}
          details={
            <p className="text-fg-muted">
              {REASONS[state.result.reason]}（{state.positions[0]}段 vs{" "}
              {state.positions[1]}段）
            </p>
          }
          onReplay={replay}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={bannerSeat}
          playerLabel={label(bannerSeat)}
          showTurnPhrase={phase !== "reveal"}
          stats={`${state.positions[0]}段 vs ${state.positions[1]}段 · 勝負${state.round}/${MAX_ROUNDS}`}
          action={action}
          notice={notice}
        />
      )}

      {showStairs && (
        <JiraiGlicoStairs
          positions={state.positions}
          ownMines={ownMines}
          revealed={state.revealed}
          viewer={viewer}
          highlightStep={highlightStep}
          explodeStep={explodeStep}
        />
      )}

      {phase === "mine-place" && (
        <div className="flex flex-col gap-2">
          <p className="text-center text-sm text-fg-muted">
            1〜45段から{MINE_COUNT}か所を選ぶ（{draftMines.length}/{MINE_COUNT}）
          </p>
          <JiraiGlicoMinePicker
            selected={draftMines}
            maxCount={MINE_COUNT}
            onToggle={toggleMine}
          />
          <button
            type="button"
            className="btn-primary btn-md min-h-11"
            disabled={draftMines.length !== MINE_COUNT}
            onClick={confirmMines}
          >
            地雷を確定
          </button>
        </div>
      )}

      {phase === "duel-pick" &&
        !(isCpuMatch && committed[humanSeat] !== null) && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-2">
              {HANDS.map((hand) => (
                <button
                  key={hand}
                  type="button"
                  aria-pressed={pickedHand === hand}
                  className={`btn-secondary btn-md min-h-11 px-2 ${
                    pickedHand === hand ? "ring-2 ring-accent" : ""
                  }`}
                  onClick={() => {
                    playSfx("select");
                    setPickedHand(hand);
                  }}
                >
                  <span className="block text-sm font-semibold">
                    {HAND_SHORT[hand]}
                  </span>
                  <span className="block text-xs text-fg-muted">
                    +{HAND_STEPS[hand]}段
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-primary btn-md min-h-11"
              disabled={pickedHand === null}
              onClick={confirmHand}
            >
              この手で確定
            </button>
          </div>
        )}

      {phase === "reveal" && state.lastEvent && (
        <div className="rounded-2xl border border-surface-border bg-surface-overlay/80 p-2.5 text-center sm:p-3">
          <p className="text-sm text-fg-muted">同時公開</p>
          <div className="mt-1.5 flex justify-center gap-6 text-sm">
            <div>
              <p className="text-fg-subtle">{label(0)}</p>
              <p className="font-semibold">{HAND_LABEL[state.lastEvent.hands[0]]}</p>
            </div>
            <div>
              <p className="text-fg-subtle">{label(1)}</p>
              <p className="font-semibold">{HAND_LABEL[state.lastEvent.hands[1]]}</p>
            </div>
          </div>
          <p className="mt-1.5 text-sm text-fg">
            {state.lastEvent.winner === null
              ? "あいこ"
              : `${label(state.lastEvent.winner)}の勝ち（${state.lastEvent.landedStep}段へ）`}
            {state.lastEvent.hitOpponentMine
              ? ` · 地雷！${state.lastEvent.finalStep}段へ後退`
              : ""}
            {state.lastEvent.revealedOwnMine ? " · 自分の地雷を公開" : ""}
          </p>
        </div>
      )}

      {phase === "game-over" && (
        <p className="text-center text-xs text-fg-subtle">
          ゴールは{GOAL_STEP}段以上
        </p>
      )}
    </div>
  );
}

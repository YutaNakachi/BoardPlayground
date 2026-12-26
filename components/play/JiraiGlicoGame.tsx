"use client";

import { usePlayStats } from "@/components/PlayStatsProvider";
import { OnlineRoomGate, shouldShowOnlineRoomGate } from "@/components/play/shared/OnlineRoomGate";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import { PlayModeLocalOnlineTabs } from "@/components/play/shared/PlayModeLocalOnlineTabs";
import { useJiraiReveal } from "@/components/play/jirai-glico/useJiraiReveal";
import { JiraiGlicoOnlineMatch } from "@/components/play/jirai-glico/JiraiGlicoOnlineMatch";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { useEnglish } from "@/hooks/useEnglish";
import { englishLabel } from "@/lib/i18n/play";
import { localSeatLabel } from "@/lib/local-seat-label";

import { useCallback, useEffect, useMemo, useState } from "react";
import { JiraiGlicoHand, JiraiGlicoReveal } from "@/components/play/jirai-glico/JiraiGlicoHand";
import { JiraiGlicoMinePicker } from "@/components/play/jirai-glico/JiraiGlicoMinePicker";
import { JiraiGlicoStairs } from "@/components/play/jirai-glico/JiraiGlicoStairs";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useScrollToTopOnChange } from "@/hooks/useScrollToTopOnChange";
import { HandoffGate } from "@/components/play/shared/HandoffGate";
import {
  LocalCpuHumanSeatPicker,
  resolveHumanSeatPreference,
} from "@/components/play/shared/LocalCpuHumanSeatPicker";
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

const GAME_DESCRIPTION_EN =
  "A rock paper scissors race up a 46-step stairway, inspired by a Japanese mystery novel. Hide three traps first. The winning hand climbs, and landing on your rival’s trap sends you back down.";

const GAME_DESCRIPTION =
  "青崎有吾の小説『地雷グリコ』に登場する階段のじゃんけん勝負。先に地雷を隠して置き、じゃんけんに勝った人が出した手に応じて進みます。相手の地雷を踏むと下がります。";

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

const REASONS_EN = {
  goal: "Reached step 46.",
  limit: `No one reached the top in ${MAX_ROUNDS} rounds, so the higher step wins.`,
} as const;

function playerName(
  seat: PlayerId,
  isCpuMatch: boolean,
  humanSeat: PlayerId,
  en = false
): string {
  if (!isCpuMatch) return en ? englishLabel(localSeatLabel(seat)) : localSeatLabel(seat);
  return seat === humanSeat ? (en ? "You" : "あなた") : "CPU";
}

export function JiraiGlicoGame() {
  const en = useEnglish();
  useSfxUnlock();
  const { playMode, recordLocalPlay, setPlayMode } = usePlayPage();
  const online = useOnlineRoom("jirai-glico");
  const { onlineEnabled, backendLoading } = usePlayStats();
  const onlineActive = online.phase !== "idle";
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
  const { animation, explodeStep, animateReveal, clearRevealTimer, setAnimation, setExplodeStep } = useJiraiReveal();
  const [notice, setNotice] = useState<string | undefined>();

  const localActive = phase !== "setup";
  const gameOver = phase === "game-over" || state.result !== null;

  const {
    cpuDifficulty,
    setCpuDifficulty,
    humanSeat,
    humanSeatPreference,
    setHumanSeatPreference,
    cpuSeat,
    isCpuMatch,
    prepareLocalStart,
  } = useLocalCpuMatch({
    mode: playMode.mode,
    setPlayMode,
    isOnline: onlineActive,
    localActive,
    gameOver,
    turnPlayer: activeSeat,
  });

  const stateRef = useStateRef(state);
  const committedRef = useStateRef(committed);

  const backToSetup = useCallback(() => {
    clearRevealTimer();
    setPhase("setup");
    setState(initialJiraiGlico());
    setDraftMines([]);
    setPickedHand(null);
    setCommitted([null, null]);
    setExplodeStep(null);
    setAnimation(null);
    setNotice(undefined);
    setPlayMode({ mode: "local" });
  }, [clearRevealTimer, setAnimation, setExplodeStep, setPlayMode]);

  usePlaySetupNavigation(onlineActive || phase === "setup", backToSetup);
  useScrollToTopOnChange(online.phase === "waiting");

  useEffect(() => {
    if (online.room?.code) setPlayMode({ mode: "online", roomCode: online.room.code });
    else if (online.joinCodeFromUrl) setPlayMode({ mode: "online" });
  }, [online.room?.code, online.joinCodeFromUrl, setPlayMode]);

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
      setAnimation(null);
      setNotice(undefined);

      if (kind === "cpu") {
        setActiveSeat(seatHuman);
        setPhase("mine-place");
        return;
      }
      setActiveSeat(0);
      setPhase("mine-handoff");
    },
    [setAnimation, setExplodeStep]
  );

  const startGame = useCallback(() => {
    recordLocalPlay();
    const seat = resolveHumanSeatPreference(humanSeatPreference);
    prepareLocalStart(setupKind, seat);
    beginMinePlacement(setupKind, seat, cpuDifficulty);
  }, [
    recordLocalPlay,
    prepareLocalStart,
    setupKind,
    humanSeatPreference,
    cpuDifficulty,
    beginMinePlacement,
  ]);

  const replay = useCallback(() => {
    const seat = resolveHumanSeatPreference(humanSeatPreference);
    prepareLocalStart(setupKind, seat);
    beginMinePlacement(setupKind, seat, cpuDifficulty);
  }, [prepareLocalStart, setupKind, humanSeatPreference, cpuDifficulty, beginMinePlacement]);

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
      const next = resolveJanken(snapshot, hands[0], hands[1]);
      setState(next);
      setCommitted(hands);

      const event = next.lastEvent;
      const afterReveal = () => {
        setCommitted([null, null]);
        setPickedHand(null);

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
          setNotice(en ? "Tie · play again" : "あいこ · やり直し");
          setActiveSeat(isCpuMatch ? humanSeat : 0);
          setPhase(isCpuMatch ? "duel-pick" : "duel-handoff");
          return;
        }

        setNotice(undefined);
        setActiveSeat(isCpuMatch ? humanSeat : 0);
        setPhase(isCpuMatch ? "duel-pick" : "duel-handoff");
      };

      animateReveal(snapshot, next, afterReveal);
    },
    [animateReveal, humanSeat, isCpuMatch, en]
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

  if (shouldShowOnlineRoomGate(online)) {
    return <OnlineRoomGate online={online} onStart={() => online.handleStart()} />;
  }

  if (online.phase === "playing" || online.phase === "finished") {
    if (!online.gameState || !("positions" in online.gameState) || !("committedReady" in online.gameState) ||
        (online.mySeat !== 0 && online.mySeat !== 1)) return null;
    return <JiraiGlicoOnlineMatch key={online.room?.roundId} online={online} state={online.gameState} seat={online.mySeat} />;
  }

  if (phase === "setup" && onlineEnabled && playMode.mode === "online") {
    return (
      <OnlineSetupPanel
        title={en ? "Stairway Traps" : "地雷グリコ"}
        description={en ? GAME_DESCRIPTION_EN : GAME_DESCRIPTION}
        mode="online"
        onModeChange={(mode) => setPlayMode({ mode })}
        onlineSupported
        onCreateRoom={online.handleCreate}
        onJoinRoom={online.handleJoin}
        onStartLocal={startGame}
        initialJoinCode={online.joinCodeFromUrl}
        loading={online.loading}
        error={online.error}
      />
    );
  }

  if (phase === "setup") {
    return (
      <PlaySetupCard title={en ? "Stairway Traps" : "地雷グリコ"} description={en ? GAME_DESCRIPTION_EN : GAME_DESCRIPTION}>
        <PlayModeLocalOnlineTabs mode="local" onModeChange={(mode) => setPlayMode({ mode })} onlineSupported={onlineEnabled} onlineCapable onlineStatusLoading={backendLoading} />
        <div className="flex w-full flex-col items-center gap-3">
          <div className={`w-full max-w-[19rem] ${setupKind === "cpu" ? "hidden sm:block" : ""}`}>
            <JiraiGlicoStairs positions={[0, 0]} ownMines={[]} revealed={[]} />
          </div>
          <PlayModeLocalMatchTabs
            kind={setupKind}
            onKindChange={setSetupKind}
            cpuSupported
          />
        </div>
        {setupKind === "cpu" && (
          <>
            <PlaySetupSection label={en ? "CPU difficulty" : "CPUの強さ"}>
              <div className="flex justify-center gap-2">
                {(en ? ([["easy", "Easy"], ["normal", "Normal"]] as const) : ([["easy", "弱"], ["normal", "普通"]] as const)).map(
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
              humanSeat={humanSeatPreference}
              onHumanSeatChange={setHumanSeatPreference}
              labels={{ first: localSeatLabel(0), second: localSeatLabel(1) }}
            />
          </>
        )}
        <button className="btn-primary btn-lg" type="button" onClick={startGame}>
          {en ? "Start game" : "ゲーム開始"}
        </button>
      </PlaySetupCard>
    );
  }

  if (phase === "mine-handoff") {
    return (
      <HandoffGate
        eyebrow={en ? "Hide traps" : "地雷配置"}
        title={en ? `${playerName(activeSeat, isCpuMatch, humanSeat, true)}’s turn` : `${playerName(activeSeat, isCpuMatch, humanSeat)}の番です`}
        description={en ? "Pass the device, then start when you are ready to hide your traps. Keep the screen away from your rival." : "端末を受け取ったら、相手に画面が見えないようにして地雷を置いてください。"}
        onContinue={() => {
          setDraftMines([]);
          setPhase("mine-place");
        }}
        continueLabel={en ? "Hide traps" : "配置を開始"}
      />
    );
  }

  if (phase === "duel-handoff") {
    return (
      <HandoffGate
        eyebrow={en ? `Round ${state.round}/${MAX_ROUNDS} · step ${state.positions[0]} vs ${state.positions[1]}` : `勝負 ${state.round}/${MAX_ROUNDS} · ${state.positions[0]}段 vs ${state.positions[1]}段`}
        title={en ? `${playerName(activeSeat, isCpuMatch, humanSeat, true)}’s turn` : `${playerName(activeSeat, isCpuMatch, humanSeat)}の番です`}
        description={en ? "Pass the device, then start when you are ready to pick a hand. Keep the screen away from your rival." : "端末を受け取ったら、相手に画面が見えないようにして手を選んでください。"}
        onContinue={startDuelPick}
        continueLabel={en ? "Pick a hand" : "手を選ぶ"}
      />
    );
  }

  const label = (seat: PlayerId) => playerName(seat, isCpuMatch, humanSeat, en);
  const faceUp = animation?.faceUp ?? true;
  const bannerSeat =
    phase === "reveal" && faceUp
      ? (state.lastEvent?.winner ?? activeSeat)
      : activeSeat;

  let action = "";
  if (phase === "mine-place") {
    action =
      draftMines.length < MINE_COUNT
        ? (en ? `Choose traps (${draftMines.length}/${MINE_COUNT})` : `地雷を置く段を選ぶ（${draftMines.length}/${MINE_COUNT}）`)
        : (en ? "Confirm your traps" : "確定してください");
  } else if (phase === "duel-pick") {
    action =
      isCpuMatch && committed[humanSeat] !== null
        ? (en ? "CPU is choosing…" : "CPUが選択中…")
        : pickedHand
          ? (en ? "Confirm your hand" : "確定してください")
          : (en ? "Pick a hand" : "手を選ぶ");
  } else if (phase === "reveal") {
    action = en ? "Revealing…" : "公開中…";
  }

  const positions = animation?.positions ?? state.positions;
  const firstStatsSeat = isCpuMatch ? humanSeat : 0;
  const secondStatsSeat = firstStatsSeat === 0 ? 1 : 0;
  const stats = en
    ? `${label(firstStatsSeat)} step ${Math.min(positions[firstStatsSeat], GOAL_STEP)} · ${label(secondStatsSeat)} step ${Math.min(positions[secondStatsSeat], GOAL_STEP)}`
    : `${label(firstStatsSeat)} ${Math.min(positions[firstStatsSeat], GOAL_STEP)}段・${label(secondStatsSeat)} ${Math.min(positions[secondStatsSeat], GOAL_STEP)}段`;
  const event = phase === "reveal" ? state.lastEvent : null;
  const revealed = animation?.revealed ?? state.revealed;
  const goal = state.result?.reason === "goal" && positions.some((step) => step >= GOAL_STEP);
  const roundNotice = event && faceUp
    ? event.winner === null
      ? (en ? "Tie" : "あいこ")
      : explodeStep !== null || (!animation && event.hitOpponentMine)
        ? (en ? `Trap! Back to step ${event.finalStep}` : `地雷！${event.finalStep}段へ後退`)
        : event.revealedOwnMine && positions[event.winner] === event.finalStep
          ? (en ? "Own trap revealed" : "自分の地雷を公開")
          : (en ? `${label(event.winner)} wins` : `${label(event.winner)}の勝ち`)
    : undefined;
  return (
    <div className="mx-auto max-w-[35rem] space-y-2">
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
              {en
                ? `${REASONS_EN[state.result.reason]} (step ${state.positions[0]} vs ${state.positions[1]})`
                : <>{REASONS[state.result.reason]}（{state.positions[0]}段 vs{" "}
              {state.positions[1]}段）</>}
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
          stats={phase === "mine-place" ? undefined : stats}
          action={phase === "reveal" && faceUp ? roundNotice : action}
          notice={phase === "duel-pick" ? notice : undefined}
        />
      )}

      <JiraiGlicoStairs
        positions={positions}
        ownMines={ownMines.filter((step) => !revealed.some((mine) => mine.owner === viewer && mine.step === step))}
        revealed={revealed}
        explodeStep={explodeStep}
        goal={goal}
        jumping={animation?.jumping}
        falling={animation?.falling}
        playerLabels={en ? [label(0), label(1)] : undefined}
      />

      {phase === "mine-place" && (
        <div className="flex flex-col gap-1">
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
            {en ? "Confirm traps" : "地雷を確定"}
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
                  className={`btn-secondary min-h-11 min-w-11 flex-col gap-0 px-1 py-1 text-amber-200 ${
                    pickedHand === hand ? "ring-2 ring-accent" : ""
                  }`}
                  onClick={() => {
                    playSfx("select");
                    setPickedHand(hand);
                  }}
                >
                  <JiraiGlicoHand hand={hand} />
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-primary btn-md min-h-11"
              disabled={pickedHand === null}
              onClick={confirmHand}
            >
              {en ? "Play this hand" : "この手で確定"}
            </button>
          </div>
        )}

      {(event || (phase === "duel-pick" && isCpuMatch && committed[humanSeat] !== null)) && (
        <JiraiGlicoReveal hands={faceUp && event ? event.hands : null} labels={[label(0), label(1)]} />
      )}
    </div>
  );
}

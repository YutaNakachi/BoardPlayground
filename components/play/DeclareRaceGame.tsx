"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "@/components/play/declare-race/race.module.css";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { HandoffGate } from "@/components/play/shared/HandoffGate";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import {
  resolveHumanSeatPreference,
  type HumanSeatPreference,
} from "@/components/play/shared/LocalCpuHumanSeatPicker";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import { OnlineRoomGate, shouldShowOnlineRoomGate } from "@/components/play/shared/OnlineRoomGate";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  BOARD_ACTIONS_CLASS,
  CELL_FOCUS_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { cpuThinkDelayMs } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { chooseRaceDeclaration, chooseRaceJudgement } from "@/lib/play/declare-race/ai";
import {
  CARD_VALUES,
  RACE_GOAL,
  RACE_PENALTY,
  SECOND_START,
  createRace,
  declareMove,
  isRevealed,
  judge,
  judgeOf,
  moverOf,
  nextTurn,
  type Judgement,
  type RacePlay,
  type RacePlayer,
  type RaceState,
  type RaceStep,
} from "@/lib/play/declare-race";
import { localSeatLabel, playSeatLabel, playWinnersLabel } from "@/lib/local-seat-label";
import type { DeclareRaceOnlineState } from "@/lib/online/move-adapters/declare-race";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { getPlayerTurnStyle, playerPieceClasses } from "@/lib/player-colors";

type LocalPhase = "setup" | "playing" | "game-over";

/** 画面に見せる形の宣言記録。伏せたままの札は null */
type ShownPlay = Omit<RacePlay, "card"> & { card: number | null };

/** ローカルの RaceState とオンラインの投影を、画面用にそろえた形 */
type RaceView = {
  turn: number;
  first: RacePlayer;
  step: RaceStep;
  positions: [number, number];
  cycles: [number, number];
  handCounts: [number, number];
  /** 宣言する人の手札（見えないときは null） */
  hand: number[] | null;
  pendingDeclared: number | null;
  /** 判定待ちの札のうち、見てよいもの（オンラインで自分が伏せた札） */
  pendingCard: number | null;
  history: ShownPlay[];
  winner: RacePlayer | null;
};

function viewFromLocal(state: RaceState): RaceView {
  return {
    turn: state.turn,
    first: state.first,
    step: state.step,
    positions: state.positions,
    cycles: state.cycles,
    handCounts: [state.hands[0].length, state.hands[1].length],
    hand: state.hands[moverOf(state)],
    pendingDeclared: state.pending?.declared ?? null,
    pendingCard: null,
    history: state.history,
    winner: state.winner,
  };
}

function viewFromOnline(state: DeclareRaceOnlineState): RaceView {
  return {
    turn: state.turn,
    first: state.first,
    step: state.step,
    positions: state.positions,
    cycles: state.cycles,
    handCounts: state.handCounts,
    hand: state.myHand ?? null,
    pendingDeclared: state.pendingDeclared,
    pendingCard: state.myPendingCard ?? null,
    history: state.history,
    winner: state.winner,
  };
}

function isDeclareRaceOnlineState(state: unknown): state is DeclareRaceOnlineState {
  return typeof state === "object" && state !== null && "handCounts" in state && "pendingDeclared" in state;
}

const SETUP_DESCRIPTION = `1〜6のカードを1枚伏せて「◯マス進む」と宣言します。うそでもかまいません。相手は信じるか疑うかを選び、疑ったらカードを表にします。うそがばれたら宣言した人が${RACE_PENALTY}マス戻り、正直だったら疑った人が${RACE_PENALTY}マス戻ります。先に${RACE_GOAL}マス目に着いた方の勝ちです。`;

const COLS = 10;

/** 1〜30 のマスを、10マスずつ折り返す並びに置く */
function cellOrder(): number[][] {
  const rows: number[][] = [];
  for (let r = 0; r < RACE_GOAL / COLS; r++) {
    const row = Array.from({ length: COLS }, (_, i) => r * COLS + i + 1);
    rows.push(r % 2 === 0 ? row : row.reverse());
  }
  return rows;
}
const ROWS = cellOrder();

function Pawn({ seat, small = false, hopKey }: { seat: RacePlayer; small?: boolean; hopKey?: number }) {
  return (
    <span
      key={hopKey}
      className={`block shrink-0 rounded-full ${small ? "h-3 w-3" : "h-[58%] w-[58%] max-h-6 max-w-6"} ${playerPieceClasses(seat)} ${
        hopKey !== undefined ? styles.hop : ""
      }`}
      aria-hidden
    />
  );
}

/** 盤のコマを1マスずつ動かして見せる（実際の位置は state が持つ） */
function useSteppedPositions(target: [number, number]): [number, number] {
  const [shown, setShown] = useState<[number, number]>(target);
  const [t0, t1] = target;
  useEffect(() => {
    if (shown[0] === t0 && shown[1] === t1) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      () => {
        if (reduce) {
          setShown([t0, t1]);
          return;
        }
        // 1人ずつ1マス動かす（先に差のある方から）
        const t = [t0, t1];
        const seat = shown[0] !== t0 ? 0 : 1;
        const next: [number, number] = [shown[0], shown[1]];
        next[seat] += Math.sign(t[seat]! - shown[seat]);
        setShown(next);
      },
      reduce ? 0 : 150
    );
    return () => window.clearTimeout(timer);
  }, [shown, t0, t1]);
  return shown;
}

function GoalFlag() {
  return (
    <svg viewBox="0 0 24 24" className={`h-[60%] w-[60%] max-h-6 ${styles.flag}`} aria-hidden>
      <path d="M5 3v19" className="stroke-board-line" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 4h12l-3 4 3 4H6z" className="fill-accent-strong" />
      <path d="M6 4h4v4H6zm4 4h4v4h-4z" className="fill-fg/90" />
    </svg>
  );
}

function Track({ positions, name }: { positions: [number, number]; name: (s: RacePlayer) => string }) {
  const shown = useSteppedPositions(positions);
  const atStart = ([0, 1] as const).filter((s) => shown[s] === 0);
  return (
    <div className={boardFrameClass("wood", "w-full p-2 sm:p-3")}>
      <div className="mb-1.5 flex min-h-5 items-center gap-2 px-0.5 text-[11px] font-bold text-amber-100/90">
        <span className="rounded-md bg-black/30 px-1.5 py-0.5">スタート</span>
        <span className="flex gap-1">
          {atStart.map((s) => (
            <Pawn key={s} seat={s} small />
          ))}
        </span>
      </div>
      <div className="space-y-1" role="img" aria-label={`${name(0)}は${positions[0]}マス目、${name(1)}は${positions[1]}マス目`}>
        {ROWS.map((row, r) => (
          <div key={r} className="grid grid-cols-10 gap-1">
            {row.map((cell) => {
              const here = ([0, 1] as const).filter((s) => Math.min(shown[s], RACE_GOAL) === cell);
              const goal = cell === RACE_GOAL;
              return (
                <div
                  key={cell}
                  className={`relative flex aspect-square items-center justify-center rounded-md shadow-[inset_0_-2px_0_rgba(0,0,0,0.25)] sm:aspect-[3/2] ${
                    goal
                      ? "bg-gradient-to-br from-amber-200 to-amber-400 ring-2 ring-amber-100"
                      : cell % 5 === 0
                        ? "bg-gradient-to-br from-board-maple-hi to-board-maple-hi-dark"
                        : "bg-gradient-to-br from-board-maple to-board-maple-dark"
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0 text-[9px] font-bold tabular-nums sm:text-[10px] ${
                      cell % 5 === 0 || goal ? "text-board-line" : "text-board-line/60"
                    }`}
                  >
                    {goal ? "" : cell}
                  </span>
                  {here.length === 2 ? (
                    <span className="flex -space-x-1.5">
                      <Pawn seat={0} small />
                      <Pawn seat={1} small />
                    </span>
                  ) : here.length === 1 ? (
                    <Pawn seat={here[0]!} hopKey={cell} />
                  ) : goal ? (
                    <GoalFlag />
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** カードの目（サイコロと同じ並び） */
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 2]],
};

/** 伏せ札や数字カードの見た目 */
function Card({
  value,
  size = "md",
  dim = false,
  className = "",
}: {
  value: number | null;
  size?: "sm" | "md" | "lg";
  dim?: boolean;
  className?: string;
}) {
  const box = size === "lg" ? "h-24 w-16" : size === "md" ? "h-14 w-10" : "h-7 w-5";
  if (value === null) {
    return (
      <span
        className={`inline-flex ${box} items-center justify-center rounded-lg border border-accent/40 shadow-md ${styles.back} ${dim ? "opacity-30" : ""} ${className}`}
        aria-label="伏せたカード"
      />
    );
  }
  if (size === "sm") {
    return (
      <span
        className={`inline-flex ${box} items-center justify-center rounded-md border border-surface-border bg-fg font-display text-xs font-black tabular-nums text-surface-base ${dim ? "opacity-30" : ""} ${className}`}
      >
        {value}
      </span>
    );
  }
  return (
    <span
      className={`relative inline-flex ${box} flex-col rounded-lg border border-amber-200/60 bg-gradient-to-b from-fg to-amber-50 p-1 shadow-md ${dim ? "opacity-30" : ""} ${className}`}
      aria-label={`${value}のカード`}
    >
      <span className="font-display text-xs font-black leading-none tabular-nums text-accent-strong">{value}</span>
      <span className="grid flex-1 grid-cols-3 grid-rows-3 place-items-center px-0.5 pb-1">
        {PIPS[value]?.map(([r, c]) => (
          <span
            key={`${r}-${c}`}
            className={`rounded-full bg-surface-base ${size === "lg" ? "h-2.5 w-2.5" : "h-1.5 w-1.5"}`}
            style={{ gridRow: r + 1, gridColumn: c + 1 }}
          />
        ))}
      </span>
    </span>
  );
}

const STAMP: Record<RacePlay["outcome"], { text: string; tone: string }> = {
  believed: { text: "信じた", tone: "border-sky-300 text-sky-200" },
  honest: { text: "正直", tone: "border-emerald-300 text-emerald-200" },
  lie: { text: "うそ！", tone: "border-red-400 text-red-300" },
};

/** 手札が6枚そろってから出したカード（相手から見える形）と残り枚数 */
function SeatPanel({
  seat,
  name,
  state,
  active,
  showAll,
}: {
  seat: RacePlayer;
  name: string;
  state: RaceView;
  active: boolean;
  showAll: boolean;
}) {
  const style = getPlayerTurnStyle(seat);
  const plays = state.history.filter((p) => p.player === seat && p.cycle === state.cycles[seat]);
  const left = state.handCounts[seat];
  return (
    <div
      className={`rounded-2xl border px-3 py-2 transition-colors motion-reduce:transition-none ${
        active ? `${style.sectionBorder} ${style.sectionBg}` : "border-surface-border bg-surface-raised"
      }`}
    >
      <div className="flex items-center gap-2">
        <Pawn seat={seat} small />
        <span className="truncate text-sm font-bold text-fg">{name}</span>
        <span className="ml-auto shrink-0 font-display text-xl font-black tabular-nums text-fg">
          {state.positions[seat]}
          <span className="ml-0.5 text-xs font-normal text-fg-muted">マス</span>
        </span>
      </div>
      <div className="mt-1 flex min-h-7 items-center gap-1" aria-label={`手札が6枚そろってから出したカード${plays.length}枚、手札の残り${left}枚`}>
        {plays.map((p) => (
          <span key={p.turn} title={`宣言${p.declared}`}>
            <Card size="sm" value={isRevealed(p) || showAll ? p.card : null} />
          </span>
        ))}
        <span className="ml-auto text-[11px] text-fg-muted">残り{left}枚</span>
      </div>
    </div>
  );
}

const OUTCOME_TEXT: Record<RacePlay["outcome"], string> = {
  believed: "信じた",
  honest: "疑った → 正直",
  lie: "疑った → うそ",
};

function HistoryList({
  history,
  name,
  showAll,
}: {
  history: ShownPlay[];
  name: (s: RacePlayer) => string;
  showAll: boolean;
}) {
  if (history.length === 0) return null;
  const recent = showAll ? history : history.slice(-6);
  return (
    <div className="rounded-2xl border border-surface-border bg-surface-raised p-3">
      <p className="mb-2 text-xs font-bold text-fg-muted">{showAll ? "すべての宣言（伏せ札も公開）" : "最近の宣言"}</p>
      <ol className="space-y-1">
        {[...recent].reverse().map((p) => {
          const tone = p.outcome === "lie" ? "text-red-300" : p.outcome === "honest" ? "text-emerald-200" : "text-fg-muted";
          return (
            <li key={p.turn} className="grid grid-cols-[2rem_minmax(0,1fr)_3.2rem_7.5rem] items-center gap-2 text-xs">
              <span className="tabular-nums text-fg-subtle">{p.turn + 1}手</span>
              <span className="flex min-w-0 items-center gap-1.5">
                <Pawn seat={p.player} small />
                <span className="truncate text-fg">{name(p.player)}</span>
              </span>
              <span className="tabular-nums text-fg">宣言{p.declared}</span>
              <span className="flex items-center justify-end gap-1.5 text-fg-muted">
                <span className={`font-bold ${tone}`}>{OUTCOME_TEXT[p.outcome]}</span>
                <Card size="sm" value={isRevealed(p) || showAll ? p.card : null} />
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function DeclareRaceGame() {
  const { recordLocalPlay, playMode, setPlayMode } = usePlayPage();
  const online = useOnlineRoom("declare-race");
  const { firstPlayer: onlineFirst, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [phase, setPhase] = useState<LocalPhase>("setup");
  const [firstChoice, setFirstChoice] = useState<FirstPlayerChoice>(0);
  const [difficulty, setDifficulty] = useState<CpuDifficulty>("normal");
  const [seatPreference, setSeatPreference] = useState<HumanSeatPreference>(0);
  const [state, setState] = useState<RaceState | null>(null);
  const [pickedCard, setPickedCard] = useState<number | null>(null);
  const [declared, setDeclared] = useState<number | null>(null);
  /** 同じ画面の2人対戦で、端末を渡したあとに開始を押した手番 */
  const [handoff, setHandoff] = useState<number | null>(null);

  const cpu = playMode.mode === "cpu";
  const humanSeat = (playMode.humanSeat ?? 0) as RacePlayer;

  const backToSetup = useCallback(() => {
    online.reset();
    setPhase("setup");
    setState(null);
    setPickedCard(null);
    setDeclared(null);
    setHandoff(null);
    setPlayMode({ mode: "local" });
  }, [online, setPlayMode]);
  const isSetupScreen = (phase === "setup" && online.phase === "idle") || online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, backToSetup);

  useEffect(() => {
    if (online.room?.code) setPlayMode({ mode: "online", roomCode: online.room.code });
    else if (online.joinCodeFromUrl) setPlayMode({ mode: "online" });
  }, [online.room?.code, online.joinCodeFromUrl, setPlayMode]);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      if (kind === "cpu") {
        setPlayMode({ mode: "cpu", humanSeat: resolveHumanSeatPreference(seatPreference) });
        setState(createRace(0));
      } else {
        setPlayMode({ mode: "local" });
        setState(createRace(resolveFirstPlayerChoice(firstChoice, 2) as RacePlayer));
      }
      setPickedCard(null);
      setDeclared(null);
      setHandoff(null);
      setPhase("playing");
    },
    [recordLocalPlay, setPlayMode, seatPreference, firstChoice]
  );

  // CPU の手番。相手の伏せ札は見ない
  const cpuSeat: RacePlayer = humanSeat === 0 ? 1 : 0;
  const cpuDeclares = cpu && phase === "playing" && state?.step === "declare" && moverOf(state) === cpuSeat;
  const cpuJudges = cpu && phase === "playing" && state?.step === "judge" && judgeOf(state) === cpuSeat;
  useEffect(() => {
    if (!state || (!cpuDeclares && !cpuJudges)) return;
    const timer = window.setTimeout(() => {
      let next: RaceState | null;
      if (cpuDeclares) {
        const d = chooseRaceDeclaration(state, difficulty);
        next = declareMove(state, d.card, d.declared);
      } else {
        next = judge(state, chooseRaceJudgement(state, difficulty));
      }
      if (next) {
        setState(next);
        if (next.step === "over") setPhase("game-over");
      }
    }, cpuThinkDelayMs(difficulty) + 600);
    return () => window.clearTimeout(timer);
  }, [state, cpuDeclares, cpuJudges, difficulty]);

  const inRoom = online.phase === "playing" || online.phase === "finished";
  const remote = inRoom && isDeclareRaceOnlineState(online.gameState) ? online.gameState : null;

  const submitDeclare = useCallback(() => {
    if (pickedCard === null || declared === null) return;
    if (remote) {
      void online.handleMove({ type: "declare-race-declare", card: pickedCard, declared })?.catch(() => undefined);
    } else {
      if (!state) return;
      const next = declareMove(state, pickedCard, declared);
      if (!next) return;
      setState(next);
    }
    setPickedCard(null);
    setDeclared(null);
  }, [remote, online, state, pickedCard, declared]);

  const submitJudge = useCallback(
    (j: Judgement) => {
      if (remote) {
        void online.handleMove({ type: "declare-race-judge", judgement: j })?.catch(() => undefined);
        return;
      }
      if (!state) return;
      const next = judge(state, j);
      if (!next) return;
      setState(next);
      if (next.step === "over") setPhase("game-over");
    },
    [remote, online, state]
  );

  const advance = useCallback(() => {
    if (remote) {
      void online.handleMove({ type: "declare-race-next" })?.catch(() => undefined);
      return;
    }
    if (!state) return;
    const next = nextTurn(state);
    if (next) setState(next);
  }, [remote, online, state]);

  const openingPicker = (
    <OnlineFirstPlayerPicker
      players={online.players}
      value={onlineFirst}
      onChange={online.isHost ? onFirstPlayerChange : undefined}
      readOnly={!online.isHost}
    />
  );
  if (shouldShowOnlineRoomGate(online)) {
    return <OnlineRoomGate online={online} onStart={() => online.handleStart({ firstPlayer: onlineFirst })} extra={openingPicker} />;
  }

  if (phase === "setup" && !inRoom) {
    return (
      <OnlineSetupPanel
        title="宣言すごろく"
        description={SETUP_DESCRIPTION}
        mode={playMode.mode}
        onModeChange={(mode) => setPlayMode({ mode })}
        onlineSupported
        onCreateRoom={online.handleCreate}
        onJoinRoom={online.handleJoin}
        initialJoinCode={online.joinCodeFromUrl}
        loading={online.loading}
        error={online.error}
        onStartLocal={startLocal}
        extra={(kind) =>
          kind === "cpu" ? (
            <LocalCpuSetupExtra
              kind={kind}
              difficulty={difficulty}
              onDifficultyChange={setDifficulty}
              humanSeat={seatPreference}
              onHumanSeatChange={setSeatPreference}
            />
          ) : (
            <LocalFirstPlayerPicker value={firstChoice} onChange={setFirstChoice} />
          )
        }
      />
    );
  }

  const view = remote ? viewFromOnline(remote) : state ? viewFromLocal(state) : null;
  if (!view) return null;

  const mySeat = online.mySeat as RacePlayer;
  const mover = moverOf(view);
  const judgeSeat = judgeOf(view);
  const seatName = (seat: RacePlayer) =>
    remote ? playSeatLabel(true, online.players, seat) : cpu ? (seat === humanSeat ? "あなた" : "CPU") : localSeatLabel(seat);
  const over = remote ? remote.phase === "game-over" && view.winner !== null : phase === "game-over" && view.winner !== null;
  const actor: RacePlayer | null = view.step === "declare" ? mover : view.step === "judge" ? judgeSeat : null;
  const humanActs = actor !== null && (remote ? actor === mySeat && !online.movePending : !cpu || actor === humanSeat);
  /** オンラインで「次の手番へ」を押すのは、次に宣言する人 */
  const canAdvance = remote ? remote.current === mySeat && !online.movePending : true;

  // 同じ画面の2人対戦では、カードを伏せる前に端末を渡す
  if (!remote && state && !cpu && !over && state.step === "declare" && handoff !== state.turn) {
    return (
      <HandoffGate
        eyebrow={`${state.turn + 1}手目 · 宣言`}
        title={`${seatName(mover)}の番です`}
        description="端末を受け取ったら開始してください。手札から1枚を相手に見られないように伏せ、進むマス数を宣言します。"
        continueLabel="手札を見る"
        onContinue={() => setHandoff(state.turn)}
      />
    );
  }

  const last = view.step === "reveal" || view.step === "over" ? (view.history.at(-1) ?? null) : null;
  const lastText = last
    ? last.outcome === "believed"
      ? `${seatName(judgeOf({ turn: last.turn, first: view.first }))}は信じた。${seatName(last.player)}が${last.declared}マス進む`
      : last.outcome === "honest"
        ? `カードは${last.card}で正直。${seatName(last.player)}が${last.declared}マス進み、疑った側が${RACE_PENALTY}マス戻る`
        : `カードは${last.card}でうそ。${seatName(last.player)}が${RACE_PENALTY}マス戻る`
    : null;

  const waitingFor = remote ? "相手" : cpu ? "CPU" : null;
  const action =
    waitingFor && actor !== null && actor !== (remote ? mySeat : humanSeat)
      ? view.step === "declare"
        ? `${waitingFor}がカードを伏せています…`
        : `${waitingFor}が信じるか考えています…`
      : view.step === "declare"
        ? "カードを1枚選び、進むマス数を宣言する"
        : view.step === "judge"
          ? `「${view.pendingDeclared}マス進む」を信じるか疑うか`
          : lastText ?? undefined;

  const hand = view.hand ?? [];
  const canSubmit = pickedCard !== null && declared !== null;
  const lying = canSubmit && declared! > pickedCard!;

  const pickClass = (active: boolean) =>
    `flex min-h-11 min-w-11 items-center justify-center rounded-lg border text-lg font-black tabular-nums transition motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-25 ${CELL_FOCUS_CLASS} ${
      active ? "border-accent bg-accent-strong text-white" : "border-surface-border bg-surface-overlay text-fg hover:border-accent/60"
    }`;

  return (
    <div className={PLAY_STACK_CLASS}>
      {over && view.winner !== null ? (
        <ResultPanel
          variant="inline"
          winners={[view.winner]}
          winnersLabel={remote ? playWinnersLabel(true, online.players, [view.winner]) : seatName(view.winner)}
          sfxSeat={remote ? online.mySeat : undefined}
          replayExtra={remote && online.isHost ? openingPicker : undefined}
          {...getOnlineResultReplayProps(!!remote, online, () => online.handleRematch({ firstPlayer: onlineFirst }), backToSetup)}
          details={
            <p className="text-sm text-fg-muted">
              {lastText ? `${lastText} · ` : ""}
              {seatName(0)} {view.positions[0]}マス · {seatName(1)} {view.positions[1]}マス
            </p>
          }
        />
      ) : null}

      {!over ? (
        <TurnBanner
          myTurn={remote ? remote.current === mySeat : cpu ? humanActs || actor === null : undefined}
          playerIndex={actor ?? mover}
          playerLabel={actor === null ? "結果" : seatName(actor)}
          subtitleLines={2}
          showTurnPhrase={actor !== null}
          stats={`${view.turn + 1}手目 · ${RACE_GOAL}マス目でゴール`}
          action={action}
          notice={remote ? (online.moveError ?? undefined) : undefined}
        />
      ) : null}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-3">
          <div data-board>
            <Track positions={view.positions} name={seatName} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([0, 1] as const).map((seat) => (
              <SeatPanel
                key={seat}
                seat={seat}
                name={seatName(seat)}
                state={view}
                active={!over && actor === seat}
                showAll={over || (cpu && seat === humanSeat) || (!!remote && seat === mySeat)}
              />
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {!over && view.step === "declare" && humanActs ? (
            <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-raised p-3">
              <div>
                <p className="mb-1.5 text-xs font-bold text-fg-muted">伏せるカード（あなたの手札）</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {CARD_VALUES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      disabled={!hand.includes(c)}
                      onClick={() => setPickedCard(c)}
                      className={pickClass(pickedCard === c)}
                      aria-pressed={pickedCard === c}
                      aria-label={`${c}のカード${hand.includes(c) ? "" : "（使用済み）"}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-bold text-fg-muted">宣言する数（うそでもよい）</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {CARD_VALUES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDeclared(d)}
                      className={pickClass(declared === d)}
                      aria-pressed={declared === d}
                      aria-label={`${d}マス進むと宣言`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <p className={`min-h-4 text-xs ${lying ? "text-red-300" : "text-fg-muted"}`}>
                {!canSubmit
                  ? "カードと進むマス数を選んでください"
                  : lying
                    ? `うその宣言です。疑われると${RACE_PENALTY}マス戻ります`
                    : "正直な宣言です。疑われたら相手が戻ります"}
              </p>
              <div className={BOARD_ACTIONS_CLASS}>
                <button type="button" disabled={!canSubmit} onClick={submitDeclare} className="btn-primary btn-lg w-full">
                  {canSubmit ? `伏せて「${declared}マス進む」と宣言` : "伏せて宣言する"}
                </button>
              </div>
            </div>
          ) : null}

          {!over && view.step === "judge" ? (
            <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-raised p-3">
              <div className="flex items-center gap-3">
                <Card value={view.pendingCard} size="lg" className={view.pendingCard === null ? styles.waiting : ""} />
                <p className="text-sm text-fg">
                  {seatName(mover)}の宣言
                  <span className="mt-0.5 block font-display text-2xl font-black text-fg">
                    「{view.pendingDeclared}マス進む」
                  </span>
                </p>
              </div>
              {humanActs ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => submitJudge("believe")}
                    className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border border-surface-border bg-surface-overlay px-2 py-1.5 transition hover:border-emerald-300/60 motion-reduce:transition-none ${CELL_FOCUS_CLASS}`}
                  >
                    <span className="text-base font-bold text-fg">信じる</span>
                    <span className="text-[11px] text-fg-muted">宣言どおり進ませる</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => submitJudge("doubt")}
                    className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border border-surface-border bg-surface-overlay px-2 py-1.5 transition hover:border-red-300/60 motion-reduce:transition-none ${CELL_FOCUS_CLASS}`}
                  >
                    <span className="text-base font-bold text-fg">疑う</span>
                    <span className="text-[11px] text-fg-muted">外れたら自分が{RACE_PENALTY}マス戻る</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {last && !over ? (
            <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-raised p-3">
              <div key={last.turn} className="flex items-center gap-4">
                <span className="relative shrink-0 pb-3">
                  <Card value={isRevealed(last) ? last.card : null} size="lg" className={isRevealed(last) ? styles.flip : ""} />
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center" aria-hidden>
                    <span
                      className={`whitespace-nowrap rounded-md border-2 bg-surface-base/90 px-1.5 py-0.5 font-display text-sm font-black ${STAMP[last.outcome].tone} ${styles.stamp}`}
                    >
                      {STAMP[last.outcome].text}
                    </span>
                  </span>
                </span>
                <p
                  className={`text-sm font-bold ${
                    last.outcome === "lie" ? "text-red-300" : last.outcome === "honest" ? "text-emerald-200" : "text-fg"
                  }`}
                >
                  {lastText}
                  {last.outcome === "believed" ? (
                    <span className="mt-0.5 block text-xs font-normal text-fg-muted">カードは伏せたまま捨て札へ</span>
                  ) : null}
                </p>
              </div>
              <div className={BOARD_ACTIONS_CLASS}>
                <button type="button" onClick={advance} disabled={!canAdvance} className="btn-primary btn-lg w-full">
                  {canAdvance || online.movePending ? "次の手番へ" : "相手が次の手番へ進むのを待っています"}
                </button>
              </div>
            </div>
          ) : null}

          <HistoryList history={view.history} name={seatName} showAll={over} />
        </div>
      </div>

      <p className="text-center text-[11px] text-fg-subtle">
        手札は1〜6が1枚ずつ。6枚使い切ると全部戻ります。後手は{SECOND_START}マス目から始まります。
      </p>
    </div>
  );
}

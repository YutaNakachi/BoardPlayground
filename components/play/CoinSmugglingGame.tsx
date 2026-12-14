"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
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
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  BOARD_ACTIONS_CLASS,
  CELL_FOCUS_CLASS,
  PLAY_STACK_CLASS,
} from "@/components/play/shared/board-ui";
import { SmuggleScene, type SmuggleSceneView } from "@/components/play/coin-smuggling/SmuggleScene";
import styles from "@/components/play/coin-smuggling/smuggle.module.css";
import { cpuThinkDelayMs } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { chooseSmuggleCarry, chooseSmuggleInspect } from "@/lib/play/coin-smuggling/ai";
import {
  INSPECT_COST,
  LIGHT_CHECK_THRESHOLD,
  SMUGGLE_MAX_PER_RUN,
  SMUGGLE_ROUNDS,
  canInspect,
  createSmuggle,
  inspect,
  inspectorOf,
  maxPack,
  nextRound,
  packCoins,
  runnerOf,
  type InspectAction,
  type SmugglePlayer,
  type SmuggleRound,
  type SmuggleState,
} from "@/lib/play/coin-smuggling";
import { localSeatLabel } from "@/lib/local-seat-label";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import type { PlayMode } from "@/lib/online/types";

type LocalPhase = "setup" | "playing" | "game-over";

const ART = "/games/coin-smuggling";

const SETUP_DESCRIPTION =
  "運び屋と検査官を交代しながら8回。運び屋は手持ち20枚から、毎回0〜10枚をこっそりカバンへ。検査官は中身を見ずに、通すか、軽く調べるか（6枚以上だけ見つかる）、徹底的に調べるか（2回まで）を選びます。最後に得点の多い方の勝ちです。";

const ACTION_LABEL: Record<InspectAction, string> = {
  pass: "通す",
  light: "軽く調べる",
  full: "徹底的に調べる",
};

const ACTION_HINT: Record<InspectAction, string> = {
  pass: "中身はすべて運び屋の得点",
  light: `${LIGHT_CHECK_THRESHOLD}枚以上なら没収。5枚以下は見逃す`,
  full: "1枚でも入っていれば没収",
};

const OUTCOME_LABEL: Record<SmuggleRound["outcome"], string> = {
  passed: "通過",
  missed: "見逃し",
  caught: "没収",
};

function CoinIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span className={`relative inline-block shrink-0 ${className}`} aria-hidden>
      <Image src={`${ART}/coin.webp`} alt="" fill sizes="24px" className="object-contain" />
    </span>
  );
}

function MagnifierIcon({ used }: { used: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-4 w-4 ${used ? "text-fg-subtle/40" : "text-amber-300"}`} aria-hidden>
      <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 12l5.5 5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** 各自の得点・手持ち・残りの徹底検査 */
function SeatPanel({
  seat,
  name,
  role,
  state,
  active,
  bump,
}: {
  seat: SmugglePlayer;
  name: string;
  role: "運び屋" | "検査官" | null;
  state: SmuggleState;
  active: boolean;
  bump: number;
}) {
  const style = getPlayerTurnStyle(seat);
  return (
    <div
      className={`rounded-2xl border p-3 transition-colors motion-reduce:transition-none ${
        active ? `${style.sectionBorder} ${style.sectionBg}` : "border-surface-border bg-surface-raised"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className={`h-3 w-3 shrink-0 rounded-full ${style.piece} ${style.pieceGradient}`} aria-hidden />
        <span className="truncate text-sm font-bold text-fg">{name}</span>
        {role ? (
          <span className="ml-auto shrink-0 rounded-full bg-surface-overlay px-2 py-0.5 text-[11px] text-fg-muted">{role}</span>
        ) : null}
      </div>
      <p className="mt-2 flex items-baseline gap-1">
        <span key={bump} className={`font-display text-3xl font-black tabular-nums text-fg ${bump ? styles.bump : ""}`}>
          {state.scores[seat]}
        </span>
        <span className="text-xs text-fg-muted">点</span>
      </p>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1">
          <CoinIcon />
          手持ち{state.stash[seat]}
        </span>
        <span className="inline-flex items-center gap-0.5" aria-label={`徹底検査 残り${state.fullChecks[seat]}回`}>
          {Array.from({ length: 2 }, (_, i) => (
            <MagnifierIcon key={i} used={i >= state.fullChecks[seat]} />
          ))}
        </span>
      </div>
    </div>
  );
}

function HistoryTable({
  history,
  name,
}: {
  history: SmuggleRound[];
  name: (seat: SmugglePlayer) => string;
}) {
  if (history.length === 0) return null;
  return (
    <div className="rounded-2xl border border-surface-border bg-surface-raised p-3">
      <p className="mb-2 text-xs font-bold text-fg-muted">これまでの運び</p>
      <ol className="space-y-1">
        {history.map((h) => {
          const style = getPlayerTurnStyle(h.runner);
          const tone =
            h.outcome === "caught" ? "text-red-300" : h.outcome === "missed" ? "text-amber-200" : "text-emerald-200";
          return (
            <li key={h.round} className="grid grid-cols-[2rem_minmax(0,1fr)_2.4rem_9.5rem] items-center gap-2 text-xs">
              <span className="tabular-nums text-fg-subtle">{h.round + 1}回</span>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.piece}`} aria-hidden />
                <span className="truncate text-fg">{name(h.runner)}</span>
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums text-fg">
                <CoinIcon className="h-3.5 w-3.5" />
                {h.carried}
              </span>
              <span className="text-right text-fg-muted">
                {ACTION_LABEL[h.action]} → <span className={`font-bold ${tone}`}>{OUTCOME_LABEL[h.outcome]}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** 0〜10枚を選ぶ。6枚からは軽い検査でも見つかる */
function PackPicker({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const button = (n: number) => (
    <button
      key={n}
      type="button"
      disabled={n > max}
      aria-pressed={value === n}
      onClick={() => onChange(n)}
      className={`min-h-11 rounded-lg text-base font-bold tabular-nums transition motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-30 ${CELL_FOCUS_CLASS} ${
        value === n
          ? "bg-amber-300 text-surface-base shadow-[0_0_16px_rgba(252,211,77,0.45)]"
          : "bg-surface-overlay text-fg hover:bg-surface-overlay/70"
      }`}
    >
      {n}
    </button>
  );
  return (
    <div className="space-y-2">
      <div>
        <p className="mb-1 text-[11px] text-emerald-200">0〜5枚：軽い検査は抜けられる</p>
        <div className="grid grid-cols-6 gap-1.5">{[0, 1, 2, 3, 4, 5].map(button)}</div>
      </div>
      <div>
        <p className="mb-1 text-[11px] text-red-300">6〜10枚：軽い検査でも見つかる</p>
        <div className="grid grid-cols-6 gap-1.5">
          {[6, 7, 8, 9, 10].map(button)}
        </div>
      </div>
    </div>
  );
}

export function CoinSmugglingGame() {
  const { recordLocalPlay, playMode, setPlayMode } = usePlayPage();
  const [mode, setMode] = useState<PlayMode>("local");
  const [phase, setPhase] = useState<LocalPhase>("setup");
  const [firstChoice, setFirstChoice] = useState<FirstPlayerChoice>(0);
  const [difficulty, setDifficulty] = useState<CpuDifficulty>("normal");
  const [seatPreference, setSeatPreference] = useState<HumanSeatPreference>(0);
  const [state, setState] = useState<SmuggleState | null>(null);
  const [draft, setDraft] = useState(3);
  /** 同じ画面の2人対戦で、端末を渡したあとに開始を押した手番（`回:段階`） */
  const [handoff, setHandoff] = useState<string | null>(null);

  const cpu = playMode.mode === "cpu";
  const humanSeat = (playMode.humanSeat ?? 0) as SmugglePlayer;

  const backToSetup = useCallback(() => {
    setPhase("setup");
    setState(null);
    setMode("local");
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);
  usePlaySetupNavigation(phase === "setup", backToSetup);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      if (kind === "cpu") {
        setPlayMode({ mode: "cpu", humanSeat: resolveHumanSeatPreference(seatPreference) });
        setState(createSmuggle(0));
      } else {
        setPlayMode({ mode: "local" });
        setState(createSmuggle(resolveFirstPlayerChoice(firstChoice, 2) as SmugglePlayer));
      }
      setDraft(3);
      setHandoff(null);
      setPhase("playing");
    },
    [recordLocalPlay, setPlayMode, seatPreference, firstChoice]
  );

  // CPU の手番。カバンの中身（相手が入れた枚数）は見ない
  const cpuSeat: SmugglePlayer = humanSeat === 0 ? 1 : 0;
  const cpuPacks = cpu && phase === "playing" && state?.step === "pack" && runnerOf(state) === cpuSeat;
  const cpuInspects = cpu && phase === "playing" && state?.step === "inspect" && inspectorOf(state) === cpuSeat;
  useEffect(() => {
    if (!state || (!cpuPacks && !cpuInspects)) return;
    const timer = window.setTimeout(() => {
      const next = cpuPacks
        ? packCoins(state, chooseSmuggleCarry(state, difficulty))
        : inspect(state, chooseSmuggleInspect(state, difficulty));
      if (next) setState(next);
    }, cpuThinkDelayMs(difficulty) + 700);
    return () => window.clearTimeout(timer);
  }, [state, cpuPacks, cpuInspects, difficulty]);

  const closeCase = useCallback(() => {
    if (!state) return;
    const next = packCoins(state, Math.min(draft, maxPack(state)));
    if (next) setState(next);
  }, [state, draft]);

  const chooseInspect = useCallback(
    (action: InspectAction) => {
      if (!state) return;
      const next = inspect(state, action);
      if (next) setState(next);
    },
    [state]
  );

  const advance = useCallback(() => {
    if (!state) return;
    const next = nextRound(state);
    if (!next) return;
    setState(next);
    setDraft(Math.min(3, maxPack(next)));
    if (next.step === "over") setPhase("game-over");
  }, [state]);

  if (phase === "setup") {
    return (
      <OnlineSetupPanel
        title="コイン密輸戦"
        description={SETUP_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={false}
        onCreateRoom={() => {}}
        onJoinRoom={() => {}}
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

  if (!state) return null;

  const runner = runnerOf(state);
  const inspector = inspectorOf(state);
  const seatName = (seat: SmugglePlayer) =>
    cpu ? (seat === humanSeat ? "あなた" : "CPU") : localSeatLabel(seat);
  const over = phase === "game-over" && state.winner !== null;
  const actor: SmugglePlayer | null =
    state.step === "pack" ? runner : state.step === "inspect" ? inspector : null;
  const humanActs = actor !== null && (!cpu || actor === humanSeat);
  const roundLabel = `${Math.min(state.round + 1, SMUGGLE_ROUNDS)}回目（全${SMUGGLE_ROUNDS}回）`;

  // 同じ画面の2人対戦では、秘密の入力の前に端末を渡す
  const gateKey = `${state.round}:${state.step}`;
  if (!cpu && !over && actor !== null && handoff !== gateKey) {
    const packing = state.step === "pack";
    return (
      <HandoffGate
        eyebrow={`${roundLabel} · ${packing ? "運び屋" : "検査官"}`}
        title={`${seatName(actor)}の番です`}
        description={
          packing
            ? "端末を受け取ったら開始してください。カバンに入れる枚数を、相手に見られないように選びます。"
            : `端末を受け取ったら開始してください。${seatName(runner)}のカバンを、通すか調べるか決めます。`
        }
        continueLabel={packing ? "カバンに詰める" : "検査を始める"}
        onContinue={() => setHandoff(gateKey)}
      />
    );
  }

  const last = state.step === "reveal" || state.step === "over" ? state.last : null;
  const view: SmuggleSceneView =
    last !== null
      ? { kind: "reveal", round: last }
      : state.step === "pack" && humanActs
        ? { kind: "pack", coins: draft }
        : { kind: "closed" };

  const revealText = last
    ? `${seatName(last.runner)}の${last.carried}枚に「${ACTION_LABEL[last.action]}」→ ${OUTCOME_LABEL[last.outcome]}`
    : null;

  const action = cpu && actor !== null && !humanActs
    ? state.step === "pack"
      ? "CPUがカバンに詰めています…"
      : "CPUが検査を考えています…"
    : state.step === "pack"
      ? "枚数を選んでカバンを閉じる"
      : state.step === "inspect"
        ? "通すか調べるかを選ぶ"
        : revealText ?? undefined;

  const sceneLabel =
    view.kind === "pack"
      ? `開いたカバン。${draft}枚入っています。`
      : view.kind === "closed"
        ? "閉じたカバンが検査台に置かれています。"
        : revealText ?? "";

  const runnerScoreBump = last ? state.history.length * 2 + (last.outcome === "caught" ? 0 : 1) : 0;

  return (
    <div className={PLAY_STACK_CLASS}>
      {over && state.winner !== null ? (
        <ResultPanel
          variant="inline"
          winners={state.winner === "draw" ? [0, 1] : [state.winner]}
          draw={state.winner === "draw"}
          winnersLabel={state.winner === "draw" ? undefined : seatName(state.winner)}
          onReplay={backToSetup}
          details={
            <p className="text-sm text-fg-muted">
              {seatName(0)} {state.scores[0]}点 · {seatName(1)} {state.scores[1]}点
            </p>
          }
        />
      ) : null}

      {!over ? (
        <TurnBanner
          myTurn={cpu ? humanActs || actor === null : undefined}
          playerIndex={actor ?? runner}
          playerLabel={actor === null ? "結果" : seatName(actor)}
          subtitleLines={2}
          showTurnPhrase={actor !== null}
          stats={`${roundLabel} · 運び屋：${seatName(runner)}`}
          action={action}
        />
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {([0, 1] as const).map((seat) => (
          <SeatPanel
            key={seat}
            seat={seat}
            name={seatName(seat)}
            role={over ? null : seat === runner ? "運び屋" : "検査官"}
            state={state}
            active={!over && actor === seat}
            bump={last && (seat === (last.outcome === "caught" ? inspector : last.runner)) ? runnerScoreBump : 0}
          />
        ))}
      </div>

      <div data-board>
        <SmuggleScene view={view} label={sceneLabel} />
      </div>

      {!over && state.step === "pack" && humanActs ? (
        <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-raised p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <p className="text-sm font-bold text-fg">カバンに入れる枚数</p>
            <p className="text-xs text-fg-muted">
              手持ち{state.stash[runner]}枚、相手の徹底検査は残り{state.fullChecks[inspector]}回
            </p>
          </div>
          <PackPicker value={Math.min(draft, maxPack(state))} max={maxPack(state)} onChange={setDraft} />
          <div className={BOARD_ACTIONS_CLASS}>
            <button type="button" onClick={closeCase} className="btn-primary btn-lg w-full sm:w-auto">
              {Math.min(draft, maxPack(state))}枚でカバンを閉じる
            </button>
          </div>
        </div>
      ) : null}

      {!over && state.step === "inspect" && humanActs ? (
        <div className="space-y-2">
          <p className="text-center text-xs text-fg-muted">
            {seatName(runner)}の手持ちは残り{state.stash[runner]}枚、運びは4回中{Math.floor(state.round / 2) + 1}回目
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(["pass", "light", "full"] as const).map((a) => {
              const enabled = canInspect(state, a);
              return (
                <button
                  key={a}
                  type="button"
                  disabled={!enabled}
                  onClick={() => chooseInspect(a)}
                  className={`flex min-h-16 flex-col items-start rounded-2xl border border-surface-border bg-surface-raised px-4 py-3 text-left transition hover:border-amber-300/60 hover:bg-surface-overlay disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none ${CELL_FOCUS_CLASS}`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="text-base font-bold text-fg">{ACTION_LABEL[a]}</span>
                    <span className="text-xs text-fg-muted">
                      {INSPECT_COST[a] === 0 ? "費用なし" : `費用${INSPECT_COST[a]}点`}
                    </span>
                  </span>
                  <span className="mt-1 text-xs text-fg-muted">
                    {ACTION_HINT[a]}
                    {a === "full" ? `（残り${state.fullChecks[inspector]}回）` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {!over && state.step === "reveal" ? (
        <div className={BOARD_ACTIONS_CLASS}>
          <button type="button" onClick={advance} className="btn-primary btn-lg w-full sm:w-auto">
            {state.round + 1 >= SMUGGLE_ROUNDS ? "結果を見る" : "次の運びへ"}
          </button>
        </div>
      ) : null}

      <HistoryTable history={state.history} name={seatName} />

      <p className="text-center text-[11px] text-fg-subtle">
        1回に入れられるのは{SMUGGLE_MAX_PER_RUN}枚まで。使い残した手持ちは得点になりません。
      </p>
    </div>
  );
}

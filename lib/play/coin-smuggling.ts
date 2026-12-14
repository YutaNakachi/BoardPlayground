/**
 * コイン密輸戦（仮）。2人で運び屋と検査官を交代しながら8回。
 * 仕様の叩き台: docs/coin-smuggling.md（案B）
 */

export type SmugglePlayer = 0 | 1;

/** 通す / 軽く調べる（6枚以上だけ見つかる）/ 徹底的に調べる（回数制限あり） */
export type InspectAction = "pass" | "light" | "full";

export const SMUGGLE_ROUNDS = 8;
export const SMUGGLE_STASH = 20;
export const SMUGGLE_MAX_PER_RUN = 10;
/** 軽い検査で見つかる最小の枚数 */
export const LIGHT_CHECK_THRESHOLD = 6;
export const INSPECT_COST: Record<InspectAction, number> = { pass: 0, light: 1, full: 2 };
/** 1人が検査官のときに使える徹底検査の回数 */
export const FULL_CHECKS = 2;

export type SmuggleOutcome = "passed" | "missed" | "caught";

export type SmuggleRound = {
  round: number;
  runner: SmugglePlayer;
  carried: number;
  action: InspectAction;
  outcome: SmuggleOutcome;
};

export type SmuggleStep = "pack" | "inspect" | "reveal" | "over";

export type SmuggleState = {
  /** 0 始まりの回。runner は first から交互 */
  round: number;
  first: SmugglePlayer;
  step: SmuggleStep;
  /** この回にカバンへ入れた枚数（運び屋が決めるまで null） */
  packed: number | null;
  /** 直前に開いた回（reveal 中の表示用） */
  last: SmuggleRound | null;
  stash: [number, number];
  fullChecks: [number, number];
  scores: [number, number];
  history: SmuggleRound[];
  /** 終局後の勝者。引き分けは "draw" */
  winner: SmugglePlayer | "draw" | null;
};

export function other(player: SmugglePlayer): SmugglePlayer {
  return player === 0 ? 1 : 0;
}

export function runnerOf(state: Pick<SmuggleState, "round" | "first">): SmugglePlayer {
  return state.round % 2 === 0 ? state.first : other(state.first);
}

export function inspectorOf(state: Pick<SmuggleState, "round" | "first">): SmugglePlayer {
  return other(runnerOf(state));
}

export function createSmuggle(first: SmugglePlayer = 0): SmuggleState {
  return {
    round: 0,
    first,
    step: "pack",
    packed: null,
    last: null,
    stash: [SMUGGLE_STASH, SMUGGLE_STASH],
    fullChecks: [FULL_CHECKS, FULL_CHECKS],
    scores: [0, 0],
    history: [],
    winner: null,
  };
}

/** 運び屋が入れられる最大枚数 */
export function maxPack(state: SmuggleState): number {
  return Math.min(SMUGGLE_MAX_PER_RUN, state.stash[runnerOf(state)]);
}

export function canInspect(state: SmuggleState, action: InspectAction): boolean {
  if (state.step !== "inspect") return false;
  if (action === "full") return state.fullChecks[inspectorOf(state)] > 0;
  return true;
}

export function packCoins(state: SmuggleState, count: number): SmuggleState | null {
  if (state.step !== "pack") return null;
  if (!Number.isInteger(count) || count < 0 || count > maxPack(state)) return null;
  return { ...state, packed: count, step: "inspect" };
}

export function inspectOutcome(carried: number, action: InspectAction): SmuggleOutcome {
  if (action === "pass" || carried === 0) return "passed";
  if (action === "light" && carried < LIGHT_CHECK_THRESHOLD) return "missed";
  return "caught";
}

/** 検査官の行動を決め、中身を開く。得点はこの時点で動く */
export function inspect(state: SmuggleState, action: InspectAction): SmuggleState | null {
  if (!canInspect(state, action) || state.packed === null) return null;
  const runner = runnerOf(state);
  const inspector = other(runner);
  const carried = state.packed;
  const outcome = inspectOutcome(carried, action);

  const stash = [...state.stash] as [number, number];
  stash[runner] -= carried;
  const fullChecks = [...state.fullChecks] as [number, number];
  if (action === "full") fullChecks[inspector] -= 1;
  const scores = [...state.scores] as [number, number];
  scores[inspector] -= INSPECT_COST[action];
  if (outcome === "caught") scores[inspector] += carried;
  else scores[runner] += carried;

  const entry: SmuggleRound = { round: state.round, runner, carried, action, outcome };
  return {
    ...state,
    step: "reveal",
    stash,
    fullChecks,
    scores,
    last: entry,
    history: [...state.history, entry],
  };
}

/** 開いた結果を見終えたら次の回へ。8回終われば勝敗を決める */
export function nextRound(state: SmuggleState): SmuggleState | null {
  if (state.step !== "reveal") return null;
  const round = state.round + 1;
  if (round >= SMUGGLE_ROUNDS) {
    const [a, b] = state.scores;
    return {
      ...state,
      round,
      step: "over",
      packed: null,
      winner: a === b ? "draw" : a > b ? 0 : 1,
    };
  }
  return { ...state, round, step: "pack", packed: null };
}

/** この運び屋が何回目の運びか（0〜3） */
export function runIndex(state: Pick<SmuggleState, "round">): number {
  return Math.floor(state.round / 2);
}

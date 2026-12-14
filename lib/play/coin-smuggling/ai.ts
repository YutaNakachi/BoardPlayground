import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  FULL_CHECKS,
  INSPECT_COST,
  SMUGGLE_MAX_PER_RUN,
  SMUGGLE_ROUNDS,
  SMUGGLE_STASH,
  inspectOutcome,
  inspectorOf,
  maxPack,
  runIndex,
  runnerOf,
  type InspectAction,
  type SmuggleState,
} from "@/lib/play/coin-smuggling";

const RUNS = SMUGGLE_ROUNDS / 2;

/** 運び屋から見た1回の点差（運び屋の得点 − 検査官の得点） */
export function runPayoff(carried: number, action: InspectAction): number {
  const outcome = inspectOutcome(carried, action);
  const swing = outcome === "caught" ? -carried : carried;
  return swing + INSPECT_COST[action];
}

/** 小さな線形方程式を解く（部分ピボットのガウス消去）。解けなければ null */
function solveLinear(m: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const a = m.map((row, i) => [...row, rhs[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[pivot]![col]!)) pivot = r;
    if (Math.abs(a[pivot]![col]!) < 1e-12) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = a[r]![col]! / a[col]![col]!;
      for (let c = col; c <= n; c++) a[r]![c]! -= f * a[col]![c]!;
    }
  }
  return a.map((row, i) => row[n]! / row[i]!);
}

function subsets(n: number, k: number): number[][] {
  const out: number[][] = [];
  const pick = (start: number, acc: number[]) => {
    if (acc.length === k) {
      out.push(acc);
      return;
    }
    for (let i = start; i < n; i++) pick(i + 1, [...acc, i]);
  };
  pick(0, []);
  return out;
}

/**
 * 行の人が最大化するゼロ和の行列ゲームで、行の人の最善の混合戦略と値を返す。
 * 列が少ない（3つまで）ので、台の大きさが列の数以下の解を総当たりで探す。
 */
export function solveRowPlayer(matrix: number[][]): { value: number; strategy: number[] } {
  const rows = matrix.length;
  const cols = matrix[0]!.length;
  let best = { value: -Infinity, strategy: [] as number[] };
  const consider = (p: number[]) => {
    if (p.some((x) => x < -1e-9)) return;
    let worst = Infinity;
    for (let j = 0; j < cols; j++) {
      let v = 0;
      for (let i = 0; i < rows; i++) v += p[i]! * matrix[i]![j]!;
      worst = Math.min(worst, v);
    }
    if (worst > best.value + 1e-9) best = { value: worst, strategy: p.map((x) => Math.max(0, x)) };
  };
  for (let k = 1; k <= Math.min(rows, cols); k++) {
    for (const rs of subsets(rows, k)) {
      for (const cs of subsets(cols, k)) {
        // 未知数: rs の確率 k 個と値 v。式: 各列 j∈cs で Σp_i A_ij − v = 0、Σp_i = 1
        const m: number[][] = [];
        const rhs: number[] = [];
        for (const j of cs) {
          m.push([...rs.map((i) => matrix[i]![j]!), -1]);
          rhs.push(0);
        }
        m.push([...rs.map(() => 1), 0]);
        rhs.push(1);
        const sol = solveLinear(m, rhs);
        if (!sol) continue;
        const p = new Array<number>(rows).fill(0);
        rs.forEach((i, idx) => (p[i] = sol[idx]!));
        consider(p);
      }
    }
  }
  const total = best.strategy.reduce((s, x) => s + x, 0);
  return { value: best.value, strategy: best.strategy.map((x) => x / total) };
}

/** 列の人（最小化）の最善の混合戦略 */
export function solveColumnPlayer(matrix: number[][]): number[] {
  const transposed = matrix[0]!.map((_, j) => matrix.map((row) => -row[j]!));
  return solveRowPlayer(transposed).strategy;
}

type PolicyEntry = {
  value: number;
  carry: number[];
  actions: InspectAction[];
  inspect: number[];
};

const policy = new Map<string, PolicyEntry>();

/**
 * 運び屋の k 回目（0〜3）、残りの手持ち S、検査官の残りの徹底検査 F での最善の戦い方。
 * 毎回の結果は両者に見えるので、回ごとの行列ゲームを後ろから解く。
 */
export function smugglePolicy(k: number, stash: number, fulls: number): PolicyEntry {
  const key = `${k},${stash},${fulls}`;
  const cached = policy.get(key);
  if (cached) return cached;
  if (k >= RUNS) {
    const end = { value: 0, carry: [1], actions: ["pass" as InspectAction], inspect: [1] };
    policy.set(key, end);
    return end;
  }
  const actions: InspectAction[] = fulls > 0 ? ["pass", "light", "full"] : ["pass", "light"];
  const maxCarry = Math.min(SMUGGLE_MAX_PER_RUN, stash);
  const matrix: number[][] = [];
  for (let x = 0; x <= maxCarry; x++) {
    matrix.push(
      actions.map(
        (a) => runPayoff(x, a) + smugglePolicy(k + 1, stash - x, fulls - (a === "full" ? 1 : 0)).value
      )
    );
  }
  const row = solveRowPlayer(matrix);
  const entry: PolicyEntry = {
    value: row.value,
    carry: row.strategy,
    actions,
    inspect: solveColumnPlayer(matrix),
  };
  policy.set(key, entry);
  return entry;
}

function sample(weights: number[], random: () => number): number {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]!;
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** 弱い CPU の運び方：手持ちを残り回数で割った前後を、ばらつかせて入れる */
function easyCarry(state: SmuggleState, random: () => number): number {
  const max = maxPack(state);
  const left = RUNS - runIndex(state);
  const even = Math.round(state.stash[runnerOf(state)] / left);
  const guess = even + Math.round((random() - 0.5) * 6);
  return Math.max(0, Math.min(max, guess));
}

function easyInspect(state: SmuggleState, random: () => number): InspectAction {
  const fulls = state.fullChecks[inspectorOf(state)];
  const r = random();
  if (fulls > 0 && r < 0.35) return "full";
  if (r < 0.6) return "light";
  return "pass";
}

/** CPU がカバンに入れる枚数。見るのは自分の手持ちと相手の残りの徹底検査だけ */
export function chooseSmuggleCarry(
  state: SmuggleState,
  difficulty: CpuDifficulty,
  random: () => number = Math.random
): number {
  const max = maxPack(state);
  if (difficulty === "easy" || (difficulty === "normal" && random() < 0.3)) {
    return easyCarry(state, random);
  }
  const entry = smugglePolicy(
    runIndex(state),
    state.stash[runnerOf(state)],
    state.fullChecks[inspectorOf(state)]
  );
  return Math.min(max, sample(entry.carry, random));
}

/** CPU の検査。カバンの中身は見ず、手持ち・残りの徹底検査・回数だけで決める */
export function chooseSmuggleInspect(
  state: SmuggleState,
  difficulty: CpuDifficulty,
  random: () => number = Math.random
): InspectAction {
  if (difficulty === "easy" || (difficulty === "normal" && random() < 0.3)) {
    return easyInspect(state, random);
  }
  const entry = smugglePolicy(
    runIndex(state),
    state.stash[runnerOf(state)],
    state.fullChecks[inspectorOf(state)]
  );
  return entry.actions[sample(entry.inspect, random)]!;
}

/** 両者が最善のときの、運び屋1人あたりの4回分の点差（調整・テスト用） */
export function smuggleGameValue(): number {
  return smugglePolicy(0, SMUGGLE_STASH, FULL_CHECKS).value;
}


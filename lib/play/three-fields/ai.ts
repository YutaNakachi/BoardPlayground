import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  FIELD_COUNT,
  fieldTotals,
  legalPlacements,
  type Placement,
  type ThreeFieldsView,
} from "@/lib/play/three-fields";

export type MatrixGameSolution = {
  /** 行の人（最大化する側）から見た値 */
  value: number;
  row: number[];
  col: number[];
};

/** 検証で許す、値と保証値のずれ */
const SOLUTION_TOLERANCE = 1e-6;
/** fictitious play の反復回数（単体法が検証に通らなかったときだけ使う） */
const FICTITIOUS_PLAY_ROUNDS = 20_000;

/** 行の戦略の最低期待値と、列の戦略の最高期待値 */
function guaranteedValues(payoff: ArrayLike<number>, m: number, n: number, row: readonly number[], col: readonly number[]) {
  let rowMin = Infinity;
  for (let j = 0; j < n; j++) {
    let s = 0;
    for (let i = 0; i < m; i++) s += row[i]! * payoff[i * n + j]!;
    if (s < rowMin) rowMin = s;
  }
  let colMax = -Infinity;
  for (let i = 0; i < m; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += col[j]! * payoff[i * n + j]!;
    if (s > colMax) colMax = s;
  }
  return { rowMin, colMax };
}

function isDistribution(p: readonly number[]): boolean {
  let sum = 0;
  for (const v of p) {
    if (!Number.isFinite(v) || v < -SOLUTION_TOLERANCE) return false;
    sum += v;
  }
  return Math.abs(sum - 1) <= SOLUTION_TOLERANCE;
}

/** 解が確率分布になっていて、両者の保証値が返す値と一致するか */
export function isValidSolution(payoff: ArrayLike<number>, m: number, n: number, sol: MatrixGameSolution): boolean {
  if (!Number.isFinite(sol.value) || !isDistribution(sol.row) || !isDistribution(sol.col)) return false;
  const { rowMin, colMax } = guaranteedValues(payoff, m, n, sol.row, sol.col);
  return Math.abs(rowMin - sol.value) <= SOLUTION_TOLERANCE && Math.abs(colMax - sol.value) <= SOLUTION_TOLERANCE;
}

/** 近似解（fictitious play）。互いに相手の過去の平均に最善で応じ続ける */
function fictitiousPlay(payoff: ArrayLike<number>, m: number, n: number, rounds = FICTITIOUS_PLAY_ROUNDS): MatrixGameSolution {
  const rowCount = new Float64Array(m);
  const colCount = new Float64Array(n);
  // rowGain[i] = 列のこれまでの選択に対する行 i の累計、colLoss[j] = 行の選択に対する列 j の累計
  const rowGain = new Float64Array(m);
  const colLoss = new Float64Array(n);
  let i0 = 0;
  for (let t = 0; t < rounds; t++) {
    rowCount[i0] = rowCount[i0]! + 1;
    for (let j = 0; j < n; j++) colLoss[j] = colLoss[j]! + payoff[i0 * n + j]!;
    let j0 = 0;
    for (let j = 1; j < n; j++) if (colLoss[j]! < colLoss[j0]!) j0 = j;
    colCount[j0] = colCount[j0]! + 1;
    for (let i = 0; i < m; i++) rowGain[i] = rowGain[i]! + payoff[i * n + j0]!;
    i0 = 0;
    for (let i = 1; i < m; i++) if (rowGain[i]! > rowGain[i0]!) i0 = i;
  }
  const row = Array.from(rowCount, (c) => c / rounds);
  const col = Array.from(colCount, (c) => c / rounds);
  const { rowMin } = guaranteedValues(payoff, m, n, row, col);
  return { value: rowMin, row, col };
}

/**
 * 2人ゼロ和の行列ゲームを線形計画（単体法）で解く。検証に通らなければ fictitious play の近似に切り替える。
 * payoff は行 i・列 j の得点（行の人から見た値）を i * n + j に並べたもの。
 */
function solveFlat(payoff: ArrayLike<number>, m: number, n: number, wantStrategies: boolean): MatrixGameSolution {
  const sol = simplex(payoff, m, n);
  if (sol && isValidSolution(payoff, m, n, sol)) {
    return wantStrategies ? sol : { value: sol.value, row: [], col: [] };
  }
  return fictitiousPlay(payoff, m, n);
}

function simplex(payoff: ArrayLike<number>, m: number, n: number): MatrixGameSolution | null {
  let min = Infinity;
  for (let k = 0; k < m * n; k++) if (payoff[k]! < min) min = payoff[k]!;
  const shift = 1 - min;
  // max Σy  s.t.  (A + shift) y ≤ 1, y ≥ 0。行の人の戦略は双対（スラックの被約費用）から得る
  const width = n + m + 1;
  const t = new Float64Array((m + 1) * width);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) t[i * width + j] = payoff[i * n + j]! + shift;
    t[i * width + n + i] = 1;
    t[i * width + width - 1] = 1;
  }
  const obj = m * width;
  for (let j = 0; j < n; j++) t[obj + j] = -1;
  const basis = new Int32Array(m);
  for (let i = 0; i < m; i++) basis[i] = n + i;
  // 小さすぎるピボットは誤差を増やすので使わない
  const eps = 1e-9;
  // 最大係数の規則で進め、値が動かない（退化）ピボットが続いたら巡回を避けるため Bland の規則に切り替える
  let stall = 0;
  let finished = false;
  for (let guard = 0; guard < 20_000; guard++) {
    let pc = -1;
    if (stall < 50) {
      let most = -eps;
      for (let j = 0; j < n + m; j++) {
        if (t[obj + j]! < most) {
          most = t[obj + j]!;
          pc = j;
        }
      }
    } else {
      for (let j = 0; j < n + m; j++) {
        if (t[obj + j]! < -eps) {
          pc = j;
          break;
        }
      }
    }
    if (pc < 0) {
      finished = true;
      break;
    }
    const before = t[obj + width - 1]!;
    const bland = stall >= 50;
    let pr = -1;
    let best = Infinity;
    for (let i = 0; i < m; i++) {
      const a = t[i * width + pc]!;
      if (a <= eps) continue;
      const ratio = Math.max(0, t[i * width + width - 1]!) / a;
      const tie = pr >= 0 && ratio <= best + eps;
      // 同率なら、通常は大きいピボット（誤差が小さい）、Bland のときは添字の小さい基底を選ぶ
      const better = bland ? basis[i]! < basis[pr]! : a > t[pr * width + pc]!;
      if (pr < 0 || ratio < best - eps || (tie && better)) {
        best = ratio;
        pr = i;
      }
    }
    if (pr < 0) return null;
    const prow = pr * width;
    const pv = t[prow + pc]!;
    for (let k = 0; k < width; k++) t[prow + k] = t[prow + k]! / pv;
    for (let i = 0; i <= m; i++) {
      if (i === pr) continue;
      const r = i * width;
      const f = t[r + pc]!;
      if (f === 0) continue;
      for (let k = 0; k < width; k++) t[r + k] = t[r + k]! - f * t[prow + k]!;
    }
    basis[pr] = pc;
    stall = t[obj + width - 1]! > before + eps ? 0 : stall + 1;
  }
  if (!finished) return null;
  return solveFromBasis(payoff, m, n, shift, basis);
}

/** 正方行列の連立方程式（部分ピボット付きガウス消去）。解けなければ null */
function solveLinear(a: Float64Array, rhs: Float64Array, size: number): Float64Array | null {
  for (let c = 0; c < size; c++) {
    let p = c;
    for (let r = c + 1; r < size; r++) if (Math.abs(a[r * size + c]!) > Math.abs(a[p * size + c]!)) p = r;
    if (Math.abs(a[p * size + c]!) < 1e-12) return null;
    if (p !== c) {
      for (let k = 0; k < size; k++) {
        const tmp = a[c * size + k]!;
        a[c * size + k] = a[p * size + k]!;
        a[p * size + k] = tmp;
      }
      const tmp = rhs[c]!;
      rhs[c] = rhs[p]!;
      rhs[p] = tmp;
    }
    for (let r = c + 1; r < size; r++) {
      const f = a[r * size + c]! / a[c * size + c]!;
      if (f === 0) continue;
      for (let k = c; k < size; k++) a[r * size + k] = a[r * size + k]! - f * a[c * size + k]!;
      rhs[r] = rhs[r]! - f * rhs[c]!;
    }
  }
  const x = new Float64Array(size);
  for (let r = size - 1; r >= 0; r--) {
    let s = rhs[r]!;
    for (let k = r + 1; k < size; k++) s -= a[r * size + k]! * x[k]!;
    x[r] = s / a[r * size + r]!;
  }
  return x;
}

/**
 * 単体法が見つけた最適基底から、元の係数で主・双対の解を解き直す（ピボットの誤差の積み重なりを消す）。
 * 基底の列は、構造変数 j なら (A + shift) の列 j、スラック i なら単位ベクトル e_i。
 */
function solveFromBasis(payoff: ArrayLike<number>, m: number, n: number, shift: number, basis: Int32Array): MatrixGameSolution | null {
  const entry = (i: number, k: number) => {
    const v = basis[k]!;
    return v < n ? payoff[i * n + v]! + shift : v - n === i ? 1 : 0;
  };
  // 主: Σ_k entry(i,k)·x_k = 1
  const a = new Float64Array(m * m);
  for (let i = 0; i < m; i++) for (let k = 0; k < m; k++) a[i * m + k] = entry(i, k);
  const x = solveLinear(a, new Float64Array(m).fill(1), m);
  // 双対: Σ_i entry(i,k)·u_i = c_k（構造変数は 1、スラックは 0）
  const at = new Float64Array(m * m);
  for (let k = 0; k < m; k++) for (let i = 0; i < m; i++) at[k * m + i] = entry(i, k);
  const c = new Float64Array(m);
  for (let k = 0; k < m; k++) c[k] = basis[k]! < n ? 1 : 0;
  const u = solveLinear(at, c, m);
  if (!x || !u) return null;
  const col = new Array<number>(n).fill(0);
  let total = 0;
  for (let k = 0; k < m; k++) {
    if (basis[k]! < n) {
      col[basis[k]!] = x[k]!;
      total += x[k]!;
    }
  }
  if (!(total > 0)) return null;
  const row = Array.from(u, (v) => v / total);
  for (let j = 0; j < n; j++) col[j] = col[j]! / total;
  return { value: 1 / total - shift, row, col };
}

export function solveMatrixGame(payoff: readonly (readonly number[])[]): MatrixGameSolution {
  const m = payoff.length;
  const n = payoff[0]!.length;
  return solveFlat(payoff.flat(), m, n, true);
}

/** 純粋戦略の鞍点があれば、その値と行 */
function saddlePoint(payoff: ArrayLike<number>, m: number, n: number): { value: number; i: number; j: number } | null {
  let lower = -Infinity;
  let bi = 0;
  for (let i = 0; i < m; i++) {
    let rmin = Infinity;
    for (let j = 0; j < n; j++) if (payoff[i * n + j]! < rmin) rmin = payoff[i * n + j]!;
    if (rmin > lower) {
      lower = rmin;
      bi = i;
    }
  }
  let upper = Infinity;
  let bj = 0;
  for (let j = 0; j < n; j++) {
    let cmax = -Infinity;
    for (let i = 0; i < m; i++) if (payoff[i * n + j]! > cmax) cmax = payoff[i * n + j]!;
    if (cmax < upper) {
      upper = cmax;
      bj = j;
    }
  }
  return lower === upper ? { value: lower, i: bi, j: bj } : null;
}

/** 行列ゲームの値と行の人の戦略（鞍点なら純粋戦略で済ませる） */
function solveFast(payoff: ArrayLike<number>, m: number, n: number, wantRow: boolean): MatrixGameSolution {
  const s = saddlePoint(payoff, m, n);
  if (s) {
    if (!wantRow) return { value: s.value, row: [], col: [] };
    const row = new Array<number>(m).fill(0);
    row[s.i] = 1;
    const col = new Array<number>(n).fill(0);
    col[s.j] = 1;
    return { value: s.value, row, col };
  }
  return solveFlat(payoff, m, n, wantRow);
}

/** 同じ行・同じ列をまとめてから解く。行の確率は同じ行どうしで等分する */
export function solveDeduped(payoff: ArrayLike<number>, m: number, n: number): MatrixGameSolution {
  const groupKeys = (count: number, cell: (a: number, b: number) => number, len: number) => {
    const ids = new Map<string, number>();
    const groupOf: number[] = [];
    const reps: number[] = [];
    for (let a = 0; a < count; a++) {
      let k = "";
      for (let b = 0; b < len; b++) k += `${cell(a, b)},`;
      let g = ids.get(k);
      if (g === undefined) {
        g = reps.length;
        ids.set(k, g);
        reps.push(a);
      }
      groupOf.push(g);
    }
    return { groupOf, reps };
  };
  const rows = groupKeys(m, (i, j) => payoff[i * n + j]!, n);
  const cols = groupKeys(n, (j, i) => payoff[i * n + j]!, m);
  const rm = rows.reps.length;
  const rn = cols.reps.length;
  const reduced = new Float64Array(rm * rn);
  for (let i = 0; i < rm; i++) for (let j = 0; j < rn; j++) reduced[i * rn + j] = payoff[rows.reps[i]! * n + cols.reps[j]!]!;
  const sol = solveFast(reduced, rm, rn, true);
  const restore = (groupOf: readonly number[], probs: readonly number[], groups: number) => {
    const size = new Array<number>(groups).fill(0);
    for (const g of groupOf) size[g] = size[g]! + 1;
    return groupOf.map((g) => probs[g]! / size[g]!);
  };
  return { value: sol.value, row: restore(rows.groupOf, sol.row, rm), col: restore(cols.groupOf, sol.col, rn) };
}

/** 場の差（自分 − 相手）から見た、その戦の結果（勝ち +1／引き分け 0／負け −1） */
export function outcome3(x: number, y: number, z: number): number {
  const w = (x > 0 ? 1 : 0) + (y > 0 ? 1 : 0) + (z > 0 ? 1 : 0);
  if (w >= 2) return 1;
  const l = (x < 0 ? 1 : 0) + (y < 0 ? 1 : 0) + (z < 0 ? 1 : 0);
  return l >= 2 ? -1 : 0;
}

const PERMS: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

/** 残り3枚どうしの並べ方 6×6 ごとの札の差（[σ][τ][場] を平らに並べる） */
function finalDeltas(mine: readonly number[], theirs: readonly number[]): Int32Array {
  const out = new Int32Array(6 * 6 * 3);
  for (let a = 0; a < 6; a++) {
    for (let b = 0; b < 6; b++) {
      for (let f = 0; f < 3; f++) out[(a * 6 + b) * 3 + f] = mine[PERMS[a]![f]!]! - theirs[PERMS[b]![f]!]!;
    }
  }
  return out;
}

function fillFinalPayoff(out: Float64Array, d0: number, d1: number, d2: number, deltas: Int32Array) {
  for (let k = 0; k < 36; k++) out[k] = outcome3(d0 + deltas[k * 3]!, d1 + deltas[k * 3 + 1]!, d2 + deltas[k * 3 + 2]!);
}

function asPlacements(cards: readonly number[]): Placement[] {
  return PERMS.map((p) => [cards[p[0]]!, cards[p[1]]!, cards[p[2]]!] as Placement);
}

/** 最終回の 6×6 の行列（自分の並べ方 × 相手の並べ方） */
export function finalRoundMatrix(diff: readonly number[], myHand: readonly number[], oppHand: readonly number[]) {
  const flat = new Float64Array(36);
  fillFinalPayoff(flat, diff[0]!, diff[1]!, diff[2]!, finalDeltas(myHand, oppHand));
  return { mine: asPlacements(myHand), theirs: asPlacements(oppHand), payoff: flat };
}

/** 2回目の 120×120 の行列（それぞれの先の最終回の値）。値は場の並べ替えで変わらないので差をそろえてメモする */
export function secondRoundMatrix(diff: readonly number[], myHand: readonly number[], oppHand: readonly number[]) {
  const mine = legalPlacements(myHand);
  const theirs = legalPlacements(oppHand);
  // 残り3枚の組（各20通り）に番号を振る
  const indexRests = (hand: readonly number[], options: readonly Placement[]) => {
    const ids = new Map<string, number>();
    const rests: number[][] = [];
    const idOf = options.map((p) => {
      const rest = hand.filter((c) => !p.includes(c));
      const k = rest.join(",");
      let id = ids.get(k);
      if (id === undefined) {
        id = rests.length;
        ids.set(k, id);
        rests.push(rest);
      }
      return id;
    });
    return { idOf, rests };
  };
  const { idOf: myRest, rests: myRests } = indexRests(myHand, mine);
  const { idOf: oppRest, rests: oppRests } = indexRests(oppHand, theirs);
  const deltaCache: (Int32Array | undefined)[] = [];
  const memo = new Map<number, number>();
  const scratch = new Float64Array(36);
  const m = mine.length;
  const n = theirs.length;
  const payoff = new Float64Array(m * n);
  for (let i = 0; i < m; i++) {
    const a = mine[i]!;
    for (let j = 0; j < n; j++) {
      const b = theirs[j]!;
      let x = diff[0]! + a[0] - b[0];
      let y = diff[1]! + a[1] - b[1];
      let z = diff[2]! + a[2] - b[2];
      // 3つを小さい順に
      if (x > y) [x, y] = [y, x];
      if (y > z) [y, z] = [z, y];
      if (x > y) [x, y] = [y, x];
      const pair = myRest[i]! * 32 + oppRest[j]!;
      const key = ((pair * 128 + x + 64) * 128 + y + 64) * 128 + z + 64;
      let v = memo.get(key);
      if (v === undefined) {
        let deltas = deltaCache[pair];
        if (!deltas) {
          deltas = finalDeltas(myRests[myRest[i]!]!, oppRests[oppRest[j]!]!);
          deltaCache[pair] = deltas;
        }
        fillFinalPayoff(scratch, x, y, z, deltas);
        v = solveFast(scratch, 6, 6, false).value;
        memo.set(key, v);
      }
      payoff[i * n + j] = v;
    }
  }
  return { mine, theirs, payoff };
}

function currentDiff(view: ThreeFieldsView): number[] {
  const me = fieldTotals(view.myRows);
  const opp = fieldTotals(view.oppRows);
  return me.map((v, f) => v - opp[f]!);
}

function sample<T>(items: readonly T[], weights: ArrayLike<number>, random: () => number): T {
  let total = 0;
  for (let i = 0; i < items.length; i++) total += weights[i]!;
  let x = random() * total;
  for (let i = 0; i < items.length; i++) {
    x -= weights[i]!;
    if (x <= 0 && weights[i]! > 0) return items[i]!;
  }
  for (let i = items.length - 1; i >= 0; i--) if (weights[i]! > 0) return items[i]!;
  return items[items.length - 1]!;
}

function softmaxPick<T>(items: readonly T[], scores: readonly number[], temperature: number, random: () => number): T {
  const best = Math.max(...scores);
  return sample(
    items,
    scores.map((s) => Math.exp((s - best) / temperature)),
    random
  );
}

/** 中級の見立て：相手の残りの平均を置かれたとして、2番目に有利な場の差（2場取れるか） */
function normalScore(diff: readonly number[], p: Placement, oppAvg: number, roundsLeft: number): number {
  const d = diff.map((v, f) => v + p[f]! - oppAvg);
  const sorted = [...d].sort((a, b) => b - a);
  // 2場目の差を最優先、3場目は捨ててよい。残り回数が多いほど先の札で挽回できるので控えめに見る
  return sorted[1]! + 0.15 * sorted[0]! - (roundsLeft > 1 ? 0.05 * Math.abs(sorted[2]!) : 0);
}

function chooseNormal(view: ThreeFieldsView, random: () => number): Placement {
  const diff = currentDiff(view);
  if (view.round === 2) {
    // 最終回：相手の並べ方を一様と見たときの平均で選ぶ
    const { mine, payoff } = finalRoundMatrix(diff, view.myHand, view.oppHand);
    const scores = mine.map((_, i) => {
      let s = 0;
      for (let j = 0; j < 6; j++) s += payoff[i * 6 + j]!;
      return s / 6;
    });
    return softmaxPick(mine, scores, 0.25, random);
  }
  const options = legalPlacements(view.myHand);
  const oppAvg = view.oppHand.reduce((a, b) => a + b, 0) / view.oppHand.length;
  const roundsLeft = 3 - view.round;
  const scores = options.map((p) => normalScore(diff, p, oppAvg, roundsLeft));
  return softmaxPick(options, scores, 1.2, random);
}

/**
 * 上級の1回目の重み。3枚の合計が15に近いほど重く、札の幅が4以下なら加点、
 * 1か2と5以上の2枚を組み合わせると加点し、幅が7以上なら減点する
 */
export function firstRoundWeight(p: Placement): number {
  const sorted = [...p].sort((a, b) => a - b);
  const spread = sorted[2]! - sorted[0]!;
  const sum = p[0] + p[1] + p[2];
  let w = Math.exp(-Math.abs(sum - 15) / 3);
  if (spread <= 4) w *= 1.5;
  if (sorted[0]! <= 2 && sorted[1]! >= 5) w *= 1.5;
  if (spread >= 7) w *= 0.3;
  return w;
}

function chooseHard(view: ThreeFieldsView, random: () => number): Placement {
  const diff = currentDiff(view);
  if (view.round === 0) {
    const options = legalPlacements(view.myHand);
    return sample(options, options.map(firstRoundWeight), random);
  }
  const { mine, theirs, payoff } =
    view.round === 1 ? secondRoundMatrix(diff, view.myHand, view.oppHand) : finalRoundMatrix(diff, view.myHand, view.oppHand);
  const { row } = solveDeduped(payoff, mine.length, theirs.length);
  return sample(mine, row, random);
}

/**
 * CPU の置き方。受け取るのは公開情報だけ（相手が伏せた札は型に含まれない）。
 */
export function chooseThreeFieldsPlacement(
  view: ThreeFieldsView,
  difficulty: CpuDifficulty,
  random: () => number = Math.random
): Placement {
  if (view.myHand.length < FIELD_COUNT) throw new Error("札が足りません");
  if (difficulty === "easy") {
    const options = legalPlacements(view.myHand);
    return options[Math.floor(random() * options.length)]!;
  }
  if (difficulty === "normal") return chooseNormal(view, random);
  return chooseHard(view, random);
}

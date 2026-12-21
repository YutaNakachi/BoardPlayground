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

/**
 * 2人ゼロ和の行列ゲームを線形計画（単体法、Bland の規則）で解く。
 * payoff は行 i・列 j の得点（行の人から見た値）を i * n + j に並べたもの。
 */
function solveFlat(payoff: ArrayLike<number>, m: number, n: number, wantStrategies: boolean): MatrixGameSolution {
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
  const eps = 1e-12;
  // 最大係数の規則で進め、値が動かない（退化）ピボットが続いたら巡回を避けるため Bland の規則に切り替える
  let stall = 0;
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
    if (pc < 0) break;
    const before = t[obj + width - 1]!;
    let pr = -1;
    let best = Infinity;
    for (let i = 0; i < m; i++) {
      const a = t[i * width + pc]!;
      if (a <= eps) continue;
      const ratio = t[i * width + width - 1]! / a;
      if (ratio < best - eps || (ratio <= best + eps && basis[i]! < basis[pr]!)) {
        best = ratio;
        pr = i;
      }
    }
    if (pr < 0) break;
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
  const total = t[obj + width - 1]!;
  const value = 1 / total - shift;
  if (!wantStrategies) return { value, row: [], col: [] };
  const col = new Array<number>(n).fill(0);
  for (let i = 0; i < m; i++) if (basis[i]! < n) col[basis[i]!] = t[i * width + width - 1]! / total;
  const row = Array.from({ length: m }, (_, i) => Math.max(0, t[obj + n + i]!) / total);
  return { value, row, col };
}

export function solveMatrixGame(payoff: readonly (readonly number[])[]): MatrixGameSolution {
  const m = payoff.length;
  const n = payoff[0]!.length;
  return solveFlat(payoff.flat(), m, n, true);
}

/** 純粋戦略の鞍点があれば、その値と行 */
function saddlePoint(payoff: ArrayLike<number>, m: number, n: number): { value: number; i: number } | null {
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
  for (let j = 0; j < n; j++) {
    let cmax = -Infinity;
    for (let i = 0; i < m; i++) if (payoff[i * n + j]! > cmax) cmax = payoff[i * n + j]!;
    if (cmax < upper) upper = cmax;
  }
  return lower === upper ? { value: lower, i: bi } : null;
}

/** 行列ゲームの値と行の人の戦略（鞍点なら純粋戦略で済ませる） */
function solveFast(payoff: ArrayLike<number>, m: number, n: number, wantRow: boolean): { value: number; row: number[] } {
  const s = saddlePoint(payoff, m, n);
  if (s) {
    const row = wantRow ? new Array<number>(m).fill(0) : [];
    if (wantRow) row[s.i] = 1;
    return { value: s.value, row };
  }
  const sol = solveFlat(payoff, m, n, wantRow);
  return { value: sol.value, row: sol.row };
}

/** 同じ行・同じ列をまとめてから解く。行の確率は同じ行どうしで等分する */
function solveDeduped(payoff: ArrayLike<number>, m: number, n: number): { value: number; row: number[] } {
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
  const size = new Array<number>(rm).fill(0);
  for (const g of rows.groupOf) size[g] = size[g]! + 1;
  return { value: sol.value, row: rows.groupOf.map((g) => sol.row[g]! / size[g]!) };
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

/** 上級の1回目：場の合計が偏りすぎない置き方、または一番小さい札を1つの場に捨てる置き方を重く引く */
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

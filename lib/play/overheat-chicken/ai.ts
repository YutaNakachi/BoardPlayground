import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  CAPACITY_MAX,
  CAPACITY_MIN,
  CHIP_RISE,
  CHIP_SIZES,
  MAX_CHIPS_PER_TURN,
  type ChipSize,
} from "@/lib/play/overheat-chicken";

/** CPU が見てよいのは、入れたチップから数えられる水位と、この手番の枚数だけ（上限は見ない）。 */
export type OverheatCpuView = { fill: number; placed: number };

export type OverheatCpuMove = { kind: "place"; size: ChipSize } | { kind: "end" };

/** 半単位（小チップ1枚）で数える。上限は 15〜20 の整数＝半単位で 30〜40 の偶数。 */
const HALF_STEPS: Record<ChipSize, number> = {
  s: CHIP_RISE.s * 2,
  m: CHIP_RISE.m * 2,
  l: CHIP_RISE.l * 2,
};
const CAPS: number[] = [];
for (let c = CAPACITY_MIN; c <= CAPACITY_MAX; c++) CAPS.push(c * 2);
const TOP = CAPACITY_MAX * 2;

/** 水位 h まで溢れていない、という条件で残っている上限の数 */
function alive(h: number): number {
  return CAPS.filter((cap) => cap >= h).length;
}

/** 水位 h まで耐えたとき、さらに d 上げても溢れない確率 */
export function survival(h: number, d: number): number {
  const now = alive(h);
  return now === 0 ? 0 : alive(h + d) / now;
}

const memo = new Map<string, number>();

/**
 * 手番の人が最後に勝つ確率（双方が最善を尽くすとき）。h は半単位の水位、k はこの手番の枚数。
 * 1枚目は必ず入れる。2枚目以降は入れるか、手番を終えて相手に同じ水位を渡すか。
 */
export function winChance(h: number, k: number): number {
  const key = `${h}:${k}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let best = 0;
  for (const value of actionValues(h, k).values()) best = Math.max(best, value);
  memo.set(key, best);
  return best;
}

function actionValues(h: number, k: number): Map<ChipSize | "end", number> {
  const values = new Map<ChipSize | "end", number>();
  if (k < MAX_CHIPS_PER_TURN) {
    for (const size of CHIP_SIZES) {
      const next = h + HALF_STEPS[size];
      const safe = survival(h, HALF_STEPS[size]);
      values.set(size, safe === 0 || next > TOP ? 0 : safe * winChance(next, k + 1));
    }
  }
  if (k >= 1) values.set("end", 1 - winChance(h, 0));
  return values;
}

function toHalf(fill: number): number {
  return Math.round(fill * 2);
}

function toMove(choice: ChipSize | "end"): OverheatCpuMove {
  return choice === "end" ? { kind: "end" } : { kind: "place", size: choice };
}

/** 各行動の勝率（確認・テスト用） */
export function evaluateOverheatMoves(view: OverheatCpuView): Map<ChipSize | "end", number> {
  return actionValues(toHalf(view.fill), view.placed);
}

/**
 * - easy: 危険をあまり考えない。中・大を好み、1枚ごとに半々で手番を終える
 * - normal: 勝率の近い手から確率的に選ぶ（ときどき読み違える）
 * - hard: 勝率が最も高い手。並んだら無作為
 */
export function chooseOverheatMove(
  view: OverheatCpuView,
  difficulty: CpuDifficulty,
  random: () => number = Math.random
): OverheatCpuMove | null {
  const values = evaluateOverheatMoves(view);
  if (values.size === 0) return null;
  const canEnd = values.has("end");
  const canPlace = view.placed < MAX_CHIPS_PER_TURN;

  if (difficulty === "easy") {
    if (canEnd && (!canPlace || random() < 0.5)) return { kind: "end" };
    const roll = random();
    return { kind: "place", size: roll < 0.2 ? "s" : roll < 0.6 ? "m" : "l" };
  }

  const order: (ChipSize | "end")[] = ["s", "m", "l", "end"];
  const ranked = order
    .filter((choice) => values.has(choice))
    .map((choice) => ({ choice, value: values.get(choice)! }));

  if (difficulty === "hard") {
    // 勝率が並ぶ手（序盤はすべて同じ）からは無作為に選び、入れ方を読ませない
    const top = Math.max(...ranked.map((entry) => entry.value));
    const best = ranked.filter((entry) => entry.value >= top - 1e-9);
    return toMove(best[Math.floor(random() * best.length)]!.choice);
  }

  // normal: 勝率の差が小さい手ほど取り違えやすい
  const temperature = 0.08;
  const top = Math.max(...ranked.map((entry) => entry.value));
  const weights = ranked.map((entry) => Math.exp((entry.value - top) / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = random() * total;
  for (let i = 0; i < ranked.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return toMove(ranked[i]!.choice);
  }
  return toMove(ranked[ranked.length - 1]!.choice);
}

import type { CpuDifficulty } from "@/lib/play/cpu/types";
import type { KingAndSpyCard } from "./types";

export type Role = "king" | "spy";

/**
 * 1回のカード出しを、キング側の得点 − スパイ側の得点で見た2人零和ゲームとして解く。
 * 手札 n 枚（切り札1枚＋市民 n−1 枚）のとき、双方が切り札を出す確率の均衡と、
 * そこから先の期待値 value を返す。n = 1 は切り札同士しか残らない。
 */
export type Equilibrium = { king: number; spy: number; value: number };

const PAYOFF = {
  kingVsSpy: -2, // スパイの勝ち
  kingVsCitizen: 1, // キングの勝ち
  citizenVsSpy: 1, // 市民がスパイに勝つ＝キング側の勝ち
} as const;

const solved: Equilibrium[] = [];

export function equilibrium(n: number): Equilibrium {
  if (!Number.isInteger(n) || n < 1) throw new Error("Hand size must be at least 1");
  if (solved[n]) return solved[n];
  if (n === 1) {
    solved[1] = { king: 1, spy: 1, value: PAYOFF.kingVsSpy };
    return solved[1];
  }
  const a = PAYOFF.kingVsSpy;
  const b = PAYOFF.kingVsCitizen;
  const c = PAYOFF.citizenVsSpy;
  const d = equilibrium(n - 1).value; // 市民同士は手札を1枚減らして続く
  // 行（キング側）: [K, 市民]、列（スパイ側）: [S, 市民]。鞍点がないので混合戦略。
  const denom = a - b - c + d;
  const king = (d - c) / denom;
  const spy = (d - b) / denom;
  const value = (a * d - b * c) / denom;
  solved[n] = { king, spy, value };
  return solved[n];
}

/** 相手の出し方の記録。役割と手札枚数ごとに、切り札を出した回数と観測回数を持つ。 */
export type KingAndSpyCpuMemory = Record<Role, { special: number[]; seen: number[] }>;

export function createKingAndSpyCpuMemory(): KingAndSpyCpuMemory {
  return {
    king: { special: [0, 0, 0, 0, 0, 0], seen: [0, 0, 0, 0, 0, 0] },
    spy: { special: [0, 0, 0, 0, 0, 0], seen: [0, 0, 0, 0, 0, 0] },
  };
}

/** 公開された1組から、相手が手札 n 枚のときに切り札を出したかだけを覚える。 */
export function rememberTrick(
  memory: KingAndSpyCpuMemory,
  opponentRole: Role,
  handSize: number,
  opponentCard: KingAndSpyCard
): KingAndSpyCpuMemory {
  const entry = memory[opponentRole];
  const special = entry.special.slice();
  const seen = entry.seen.slice();
  seen[handSize] = (seen[handSize] ?? 0) + 1;
  if (opponentCard.kind !== "citizen") special[handSize] = (special[handSize] ?? 0) + 1;
  return { ...memory, [opponentRole]: { special, seen } };
}

/** 記録が少ないうちは均衡に寄せた、相手が切り札を出す確率の見積もり。 */
export function estimateOpponentSpecial(
  memory: KingAndSpyCpuMemory,
  opponentRole: Role,
  handSize: number,
  prior = 3
): number {
  const base = equilibrium(handSize)[opponentRole];
  const entry = memory[opponentRole];
  const seen = entry.seen[handSize] ?? 0;
  const special = entry.special[handSize] ?? 0;
  return (base * prior + special) / (prior + seen);
}

/** 自分が切り札を出すときと市民を出すときの、自分側から見た期待値。 */
function expectedGain(role: Role, handSize: number, opponentSpecial: number) {
  const cont = equilibrium(handSize - 1).value;
  const q = opponentSpecial;
  // キング側から見た値。スパイ側は符号を反転する。
  const kingSpecial = q * PAYOFF.kingVsSpy + (1 - q) * PAYOFF.kingVsCitizen;
  const kingCitizen = q * PAYOFF.citizenVsSpy + (1 - q) * cont;
  const spySpecial = q * PAYOFF.kingVsSpy + (1 - q) * PAYOFF.citizenVsSpy;
  const spyCitizen = q * PAYOFF.kingVsCitizen + (1 - q) * cont;
  return role === "king"
    ? { special: kingSpecial, citizen: kingCitizen }
    : { special: -spySpecial, citizen: -spyCitizen };
}

/**
 * CPU の出す札を選ぶ。参照するのは自分の手札と、公開済みの札から作った記録だけ。
 * 均衡は毎回「手札から無作為（切り札は 1/n）」になる。
 * - easy: 切り札を終盤まで温存する癖がある（読めば勝てる）
 * - normal: 均衡どおりに出す（読まれにくい）
 * - hard: 相手の癖を見積もり、はっきり得なら付け込む。差が小さいときは均衡に戻す
 */
export function chooseKingAndSpyCard(
  hand: readonly KingAndSpyCard[],
  role: Role,
  difficulty: CpuDifficulty,
  memory: KingAndSpyCpuMemory,
  random: () => number = Math.random
): KingAndSpyCard | null {
  if (hand.length === 0) return null;
  const specialKind = role === "king" ? "king" : "spy";
  const special = hand.find((card) => card.kind === specialKind);
  const citizen = hand.find((card) => card.kind === "citizen");
  if (!special || !citizen) return hand[0]!;

  const n = hand.length;
  if (difficulty === "easy") {
    return random() < (n <= 2 ? 0.8 : 0.08) ? special : citizen;
  }

  let probability = equilibrium(n)[role];
  if (difficulty === "hard") {
    const opponentRole: Role = role === "king" ? "spy" : "king";
    const q = estimateOpponentSpecial(memory, opponentRole, n);
    const gain = expectedGain(role, n, q);
    const edge = gain.special - gain.citizen;
    if (Math.abs(edge) >= 0.15) {
      // 付け込むときも少し揺らして、こちらの癖を読み返されにくくする
      probability = edge > 0 ? 0.85 : probability * 0.3;
    }
  }
  return random() < probability ? special : citizen;
}

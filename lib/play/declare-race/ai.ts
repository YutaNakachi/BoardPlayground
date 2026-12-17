import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  CARD_VALUES,
  MAX_DECLARE,
  RACE_GOAL,
  RACE_PENALTY,
  currentCyclePlays,
  isRevealed,
  judgeOf,
  moverOf,
  type Judgement,
  type RacePlayer,
  type RaceState,
} from "@/lib/play/declare-race";

/** 根拠がないときに、宣言がうそである見込み */
const BASE_LIE_RATE = 0.25;
/** 信じたカードを素直に当てはめると、もう残っていないはずの数を言われたとき */
const UNLIKELY_LIE_RATE = 0.75;
/** 宣言でゴールに着くときの価値（マス換算） */
const WIN_VALUE = 100;

export type PublicHandView = {
  /** 表になっていない数（手札か、伏せたまま使ったか） */
  unrevealed: number[];
  /** 信じた宣言を正直だったとみなしたときに、まだ手札にありそうな数 */
  likely: number[];
  /** この巡目に伏せたまま使った枚数 */
  hiddenUsed: number;
};

/** 相手から見た、ある人の手札の手がかり（公開情報だけを使う） */
export function publicHandView(state: Pick<RaceState, "history" | "cycles">, player: RacePlayer): PublicHandView {
  const plays = currentCyclePlays(state, player);
  const revealed = new Set(plays.filter(isRevealed).map((p) => p.card));
  const unrevealed = CARD_VALUES.filter((c) => !revealed.has(c));
  const believed = plays.filter((p) => !isRevealed(p)).map((p) => p.declared);
  // 大きい宣言から、それを満たす一番小さいカードを当てはめる。満たせなければうそで、小さいカードを使ったとみなす
  const free = [...unrevealed];
  for (const d of [...believed].sort((a, b) => b - a)) {
    const i = free.findIndex((c) => c >= d);
    free.splice(i >= 0 ? i : 0, 1);
  }
  return { unrevealed, likely: free, hiddenUsed: believed.length };
}

/** 判定する側から見た、宣言がうその見込み */
export function lieChance(view: PublicHandView, declared: number): number {
  if (view.unrevealed.length === 0) return 0;
  const max = Math.max(...view.unrevealed);
  if (declared > max) return 1;
  // 手札がすべて分かっていて、どれも宣言以上なら必ず正直
  if (view.hiddenUsed === 0 && declared <= Math.min(...view.unrevealed)) return 0;
  if (declared <= 1) return 0;
  if (view.likely.some((c) => c >= declared)) return BASE_LIE_RATE;
  return UNLIKELY_LIE_RATE;
}

/** 疑ったほうが得になる、うその見込みの境目（疑いが外れると2マス戻る） */
export function doubtThreshold(declared: number): number {
  return RACE_PENALTY / (declared + 2 * RACE_PENALTY);
}

/** 判定する側の CPU。伏せたカードは見ない */
export function chooseRaceJudgement(
  state: RaceState,
  difficulty: CpuDifficulty,
  random: () => number = Math.random
): Judgement {
  const pending = state.pending;
  if (state.step !== "judge" || pending === null) return "believe";
  const mover = moverOf(state);
  const declared = pending.declared;
  const view = publicHandView(state, mover);
  const p = lieChance(view, declared);
  if (p === 0) return "believe";
  // 信じたら相手がゴールするなら、うその見込みがある限り疑う
  if (state.positions[mover] + declared >= RACE_GOAL) {
    return difficulty === "easy" && random() < 0.4 ? "believe" : "doubt";
  }
  if (p === 1) return difficulty === "easy" && random() < 0.3 ? "believe" : "doubt";
  if (difficulty === "easy") return random() < 0.25 + declared * 0.03 ? "doubt" : "believe";
  const margin = p - doubtThreshold(declared);
  if (difficulty === "normal") return margin + (random() - 0.5) * 0.3 > 0 ? "doubt" : "believe";
  // 上級: 境目の近くでは確率で混ぜ、読まれにくくする
  const q = 1 / (1 + Math.exp(-margin * 14));
  return random() < q ? "doubt" : "believe";
}

/** 宣言する側が見込む、相手が疑う確率 */
export function expectedDoubt(state: RaceState, declared: number): number {
  const mover = moverOf(state);
  const p = lieChance(publicHandView(state, mover), declared);
  if (p === 0) return 0;
  if (state.positions[mover] + declared >= RACE_GOAL) return 0.95;
  if (p === 1) return 0.95;
  return 1 / (1 + Math.exp(-(p - doubtThreshold(declared)) * 10));
}

export type DeclareOption = { card: number; declared: number; value: number };

/** 宣言の候補ごとの見込み（マス換算）。カードを使う重みも引く */
export function scoreDeclarations(state: RaceState, cardWeight = 0.8): DeclareOption[] {
  const mover = moverOf(state);
  const judgeSeat = judgeOf(state);
  const pos = state.positions[mover];
  const oppPos = state.positions[judgeSeat];
  const out: DeclareOption[] = [];
  for (const card of state.hands[mover]) {
    for (let declared = 1; declared <= MAX_DECLARE; declared++) {
      const q = expectedDoubt(state, declared);
      const reach = pos + declared >= RACE_GOAL ? WIN_VALUE : declared;
      const caught = -Math.min(RACE_PENALTY, pos);
      const honestDoubted = reach + Math.min(RACE_PENALTY, oppPos);
      const lie = declared > card;
      const value = (1 - q) * reach + q * (lie ? caught : honestDoubted) - cardWeight * card;
      out.push({ card, declared, value });
    }
  }
  return out;
}

/** 宣言する側の CPU。どのカードを伏せ、何マスと言うか */
export function chooseRaceDeclaration(
  state: RaceState,
  difficulty: CpuDifficulty,
  random: () => number = Math.random
): { card: number; declared: number } {
  const hand = state.hands[moverOf(state)];
  if (difficulty === "easy") {
    const card = hand[Math.floor(random() * hand.length)]!;
    if (random() < 0.2) return { card, declared: Math.min(MAX_DECLARE, card + 1 + Math.floor(random() * 3)) };
    return { card, declared: card };
  }
  const options = scoreDeclarations(state);
  const temperature = difficulty === "hard" ? 0.6 : 1.4;
  const best = Math.max(...options.map((o) => o.value));
  const weights = options.map((o) => Math.exp((o.value - best) / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = random() * total;
  for (let i = 0; i < options.length; i++) {
    x -= weights[i]!;
    if (x <= 0) return { card: options[i]!.card, declared: options[i]!.declared };
  }
  const last = options[options.length - 1]!;
  return { card: last.card, declared: last.declared };
}

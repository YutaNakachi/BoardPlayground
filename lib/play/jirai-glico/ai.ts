import { pickRandom } from "@/lib/play/cpu/random";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  GOAL_STEP,
  HAND_STEPS,
  HANDS,
  MINE_COUNT,
  MINE_DROP,
  MINE_MAX,
  MINE_MIN,
  otherPlayer,
  type JankenHand,
  type JiraiGlicoState,
  type PlayerId,
} from "./index";

/** 3と6の組み合わせで0から到達しやすい段（人間が止まりやすい候補） */
function stickySteps(): number[] {
  const reach = new Set<number>([0]);
  const frontier = [0];
  while (frontier.length > 0) {
    const cur = frontier.pop()!;
    for (const step of [3, 6]) {
      const next = cur + step;
      if (next > MINE_MAX || reach.has(next)) continue;
      reach.add(next);
      frontier.push(next);
    }
  }
  return [...reach].filter((s) => s >= MINE_MIN && s <= MINE_MAX).sort((a, b) => a - b);
}

const STICKY = stickySteps();

function randomDistinctMines(random: () => number): number[] {
  const pool = Array.from({ length: MINE_MAX - MINE_MIN + 1 }, (_, i) => i + MINE_MIN);
  const picks: number[] = [];
  while (picks.length < MINE_COUNT && pool.length > 0) {
    const idx = Math.floor(random() * pool.length);
    picks.push(pool.splice(idx, 1)[0]!);
  }
  return picks.sort((a, b) => a - b);
}

function biasedMines(random: () => number): number[] {
  const preferred = [...STICKY];
  const picks: number[] = [];
  while (picks.length < MINE_COUNT && preferred.length > 0) {
    const idx = Math.floor(random() * preferred.length);
    const step = preferred.splice(idx, 1)[0]!;
    if (!picks.includes(step)) picks.push(step);
  }
  while (picks.length < MINE_COUNT) {
    const step = MINE_MIN + Math.floor(random() * (MINE_MAX - MINE_MIN + 1));
    if (!picks.includes(step)) picks.push(step);
  }
  return picks.sort((a, b) => a - b);
}

export function chooseMines(
  difficulty: CpuDifficulty,
  random: () => number = Math.random
): number[] {
  if (difficulty === "easy") return randomDistinctMines(random);
  return biasedMines(random);
}

function knownDangerSteps(state: JiraiGlicoState, mover: PlayerId): Set<number> {
  const opponent = otherPlayer(mover);
  const danger = new Set<number>();
  for (const mine of state.revealed) {
    if (mine.owner === opponent && !mine.disabled) danger.add(mine.step);
  }
  return danger;
}

function scoreHand(state: JiraiGlicoState, cpu: PlayerId, hand: JankenHand): number {
  const from = state.positions[cpu];
  const land = from + HAND_STEPS[hand];
  const danger = knownDangerSteps(state, cpu);
  let score = 0;

  if (land >= GOAL_STEP) {
    if (!danger.has(land)) return 1_000_000;
    const after = Math.max(0, land - MINE_DROP);
    return after >= GOAL_STEP ? 900_000 : -50_000;
  }

  if (danger.has(land)) score -= 40_000;
  else score += land * 10;

  const opp = otherPlayer(cpu);
  const oppFrom = state.positions[opp];
  for (const oppHand of HANDS) {
    const beats =
      (oppHand === "rock" && hand === "scissors") ||
      (oppHand === "scissors" && hand === "paper") ||
      (oppHand === "paper" && hand === "rock");
    if (!beats) continue;
    const oppLand = oppFrom + HAND_STEPS[oppHand];
    const ownMineThere = state.mines[cpu].includes(oppLand);
    const alreadyDisabled = state.revealed.some(
      (m) => m.owner === cpu && m.step === oppLand && m.disabled
    );
    if (ownMineThere && !alreadyDisabled) score += 8_000;
    if (oppLand >= GOAL_STEP) score -= 25_000;
  }

  score += HAND_STEPS[hand] * 3;
  return score;
}

export function chooseHand(
  state: JiraiGlicoState,
  cpu: PlayerId,
  difficulty: CpuDifficulty
): JankenHand {
  if (difficulty === "easy") {
    return pickRandom(HANDS) ?? "rock";
  }

  const scored = HANDS.map((hand) => ({ hand, score: scoreHand(state, cpu, hand) }));
  const best = Math.max(...scored.map((s) => s.score));
  const tier = scored.filter((s) => s.score === best);
  return pickRandom(tier)?.hand ?? "rock";
}

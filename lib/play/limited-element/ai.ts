import { pickRandom } from "@/lib/play/cpu/random";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  compareElements,
  handTotal,
  inferOpponentHand,
  publicBoard,
} from "./rules";
import {
  ELEMENT_KINDS,
  type ElementHand,
  type ElementKind,
  type LimitedElementState,
  type PlayerId,
} from "./types";

export type LimitedCpuDifficulty = Extract<CpuDifficulty, "easy" | "normal">;

function opponentDistribution(
  state: LimitedElementState,
  selfSeat: PlayerId,
  opponentSeat: PlayerId
): ElementHand {
  const snapped = state.pairHandSnapshot[opponentSeat];
  if (snapped) return { ...snapped };

  if (state.mode === "duel") {
    const selfSnap =
      state.pairHandSnapshot[selfSeat] ?? state.players[selfSeat]!.hand;
    return inferOpponentHand(publicBoard(state.players), selfSnap);
  }

  const totals = publicBoard(state.players);
  const mine = state.players[selfSeat]!.hand;
  return inferOpponentHand(totals, mine);
}

/** 勝ち=1・あいこ=0.5・負け=0 の期待値 */
function expectedScore(myKind: ElementKind, opponentDist: ElementHand): number {
  const total = handTotal(opponentDist);
  if (total <= 0) return 0.5;
  let score = 0;
  for (const opp of ELEMENT_KINDS) {
    const count = opponentDist[opp];
    if (count <= 0) continue;
    const cmp = compareElements(myKind, opp);
    const value = cmp === 1 ? 1 : cmp === 0 ? 0.5 : 0;
    score += (count / total) * value;
  }
  return score;
}

export function chooseMove(
  state: LimitedElementState,
  seat: PlayerId,
  difficulty: LimitedCpuDifficulty
): ElementKind | null {
  const current = state.players[seat];
  if (!current || current.eliminated) return null;
  const pool = ELEMENT_KINDS.filter((kind) => current.hand[kind] > 0);
  if (pool.length === 0) return null;

  if (difficulty === "easy") {
    return pickRandom(pool);
  }

  if (!state.activePair) return pickRandom(pool);
  const opponent: PlayerId =
    state.activePair.a === seat ? state.activePair.b : state.activePair.a;
  const oppDist = opponentDistribution(state, seat, opponent);

  let best: ElementKind | null = null;
  let bestScore = -Infinity;
  for (const kind of pool) {
    const score = expectedScore(kind, oppDist);
    if (score > bestScore) {
      bestScore = score;
      best = kind;
    }
  }
  return best ?? pickRandom(pool);
}

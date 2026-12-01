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
  type LimitedElementMode,
  type LimitedElementState,
  type PlayerId,
} from "./types";

export type LimitedCpuDifficulty = Extract<CpuDifficulty, "easy" | "normal">;

/**
 * CPU が参照してよい公開寄りの入力だけ。
 * 他人の種類別手札は含めない（2人戦は公開残数−自分で相手が確定する）。
 */
export type LimitedCpuView = {
  mode: LimitedElementMode;
  selfSeat: PlayerId;
  opponentSeat: PlayerId;
  myHand: ElementHand;
  publicCounts: ElementHand;
  /** 各席の残り総枚数のみ（種類内訳は非公開） */
  cardTotals: readonly number[];
};

export function buildCpuView(
  state: LimitedElementState,
  seat: PlayerId
): LimitedCpuView | null {
  if (!state.activePair) return null;
  const player = state.players[seat];
  if (!player || player.eliminated) return null;
  const opponent: PlayerId =
    state.activePair.a === seat ? state.activePair.b : state.activePair.a;
  return {
    mode: state.mode,
    selfSeat: seat,
    opponentSeat: opponent,
    myHand: { ...player.hand },
    publicCounts: publicBoard(state.players),
    cardTotals: state.players.map((p) =>
      p.eliminated ? 0 : handTotal(p.hand)
    ),
  };
}

function estimateOpponentDist(view: LimitedCpuView): ElementHand {
  if (view.mode === "duel") {
    // 2人戦：公開残数 − 自分 = 相手の手札（確定）
    return inferOpponentHand(view.publicCounts, view.myHand);
  }
  // テーブル：公開残数 − 自分を「自分以外の合計分布」とし、
  // 対戦相手の総枚数でスケールした推定分布にする（種類内訳は読めない）。
  const othersPool = inferOpponentHand(view.publicCounts, view.myHand);
  const oppTotal = view.cardTotals[view.opponentSeat] ?? 0;
  const othersTotal = handTotal(othersPool);
  if (oppTotal <= 0 || othersTotal <= 0) {
    return { rock: 0, scissors: 0, paper: 0 };
  }
  // 相手が持つ枚数は oppTotal。種類比は他者プールと同じと仮定。
  return {
    rock: (othersPool.rock / othersTotal) * oppTotal,
    scissors: (othersPool.scissors / othersTotal) * oppTotal,
    paper: (othersPool.paper / othersTotal) * oppTotal,
  };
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
  view: LimitedCpuView,
  difficulty: LimitedCpuDifficulty
): ElementKind | null {
  const pool = ELEMENT_KINDS.filter((kind) => view.myHand[kind] > 0);
  if (pool.length === 0) return null;

  if (difficulty === "easy") {
    return pickRandom(pool);
  }

  const oppDist = estimateOpponentDist(view);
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

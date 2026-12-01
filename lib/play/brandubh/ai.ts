import { chooseScoredMove } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { applyBrandubhMove, brandubhMoves, type Move, type Player, type BrandubhState, SIZE } from "../brandubh";

const WIN = 1_000_000;

function evaluate(state: BrandubhState, player: Player): number {
  if (state.result) {
    if (state.result.winner === null) return 0;
    return state.result.winner === player ? WIN : -WIN;
  }

  let defenders = 0;
  let attackers = 0;
  let king = -1;
  for (const [index, piece] of state.board.entries()) {
    if (piece?.king) king = index;
    else if (piece?.player === 0) attackers++;
    else if (piece?.player === 1) defenders++;
  }

  const row = Math.floor(king / SIZE);
  const col = king % SIZE;
  const edge = SIZE - 1;
  const distanceToCorner = Math.min(row, edge - row) + Math.min(col, edge - col);
  const defendingScore = ((8 - attackers) - (4 - defenders)) * 100 - distanceToCorner * 12;
  return player === 1 ? defendingScore : -defendingScore;
}

export function chooseMove(state: BrandubhState, difficulty: CpuDifficulty): Move | null {
  const player = state.current;
  return chooseScoredMove(difficulty, brandubhMoves(state), (move) => {
    const next = applyBrandubhMove(state, move);
    if (next.result || difficulty === "easy") return evaluate(next, player);

    // 普通では相手が最も有利になる応手を見てから選ぶ。
    let worst = Infinity;
    for (const reply of brandubhMoves(next)) {
      worst = Math.min(worst, evaluate(applyBrandubhMove(next, reply), player));
      if (worst === -WIN) break;
    }
    return worst;
  }, WIN);
}

import { chooseScoredMove, opponentSeat } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { applyHasamiShogiMove, hasamiShogiMoves, type Move, type Player, type HasamiShogiState } from "../hasami-shogi";

const WIN = 1_000_000;

function evaluate(state: HasamiShogiState, player: Player): number {
  if (state.result) {
    if (state.result.winner === null) return 0;
    return state.result.winner === player ? WIN : -WIN;
  }

  return (state.captured[player] - state.captured[opponentSeat(player)]) * 100;
}

export function chooseMove(state: HasamiShogiState, difficulty: CpuDifficulty): Move | null {
  const player = state.current;
  return chooseScoredMove(difficulty, hasamiShogiMoves(state), (move) => {
    const next = applyHasamiShogiMove(state, move);
    if (next.result || difficulty === "easy") return evaluate(next, player);

    // 普通では相手が最も有利になる応手を見てから選ぶ。
    let worst = Infinity;
    for (const reply of hasamiShogiMoves(next)) {
      worst = Math.min(worst, evaluate(applyHasamiShogiMove(next, reply), player));
      if (worst === -WIN) break;
    }
    return worst;
  }, WIN);
}

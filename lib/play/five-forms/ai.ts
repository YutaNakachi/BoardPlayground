import { chooseScoredMove, opponentSeat } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  SIZE,
  applyFiveFormsMove,
  fiveFormsMoves,
  targetTempleOf,
  type Cell,
  type FiveFormsState,
  type Move,
  type Player,
} from "../five-forms";

const WIN = 1_000_000;

function masterIndex(board: readonly Cell[], player: Player): number {
  return board.findIndex((cell) => cell?.player === player && cell.kind === "master");
}

function manhattan(a: number, b: number): number {
  const ar = Math.floor(a / SIZE);
  const ac = a % SIZE;
  const br = Math.floor(b / SIZE);
  const bc = b % SIZE;
  return Math.abs(ar - br) + Math.abs(ac - bc);
}

function evaluate(state: FiveFormsState, player: Player): number {
  if (state.result) {
    if (state.result.winner === null) return 0;
    return state.result.winner === player ? WIN : -WIN;
  }

  const opponent = opponentSeat(player);
  const myMaster = masterIndex(state.board, player);
  const theirMaster = masterIndex(state.board, opponent);
  if (myMaster < 0) return -WIN;
  if (theirMaster < 0) return WIN;

  let score = 0;
  const myTempleDist = manhattan(myMaster, targetTempleOf(player));
  const theirTempleDist = manhattan(theirMaster, targetTempleOf(opponent));
  score += (6 - myTempleDist) * 40;
  score -= (6 - theirTempleDist) * 40;

  let myStudents = 0;
  let theirStudents = 0;
  for (const cell of state.board) {
    if (!cell || cell.kind !== "student") continue;
    if (cell.player === player) myStudents += 1;
    else theirStudents += 1;
  }
  score += (myStudents - theirStudents) * 18;

  // 相手師範に隣接している自分の駒はけん制
  for (let i = 0; i < state.board.length; i++) {
    const cell = state.board[i];
    if (!cell) continue;
    if (cell.player === player && manhattan(i, theirMaster) === 1) score += 12;
    if (cell.player === opponent && manhattan(i, myMaster) === 1) score -= 12;
  }

  return score;
}

export function chooseMove(state: FiveFormsState, difficulty: CpuDifficulty): Move | null {
  const player = state.current;
  return chooseScoredMove(
    difficulty,
    fiveFormsMoves(state),
    (move) => {
      const next = applyFiveFormsMove(state, move);
      if (next.result || difficulty === "easy") return evaluate(next, player);

      let worst = Infinity;
      for (const reply of fiveFormsMoves(next)) {
        worst = Math.min(worst, evaluate(applyFiveFormsMove(next, reply), player));
        if (worst === -WIN) break;
      }
      if (worst === Infinity) return evaluate(next, player);
      return worst;
    },
    WIN
  );
}

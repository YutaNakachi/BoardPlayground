import { pickRandom } from "@/lib/play/cpu/random";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  applyGivenFourMove,
  emptyCells,
  givenFourMoves,
  pieceGivesImmediateWin,
  placementWins,
  type GivenFourMove,
  type GivenFourState,
  type PieceId,
} from "../given-four";

const CENTER = new Set([5, 6, 9, 10]);

function countSafeGivePieces(
  board: readonly (PieceId | null)[],
  pool: readonly PieceId[],
  squareWins: boolean
): number {
  return pool.filter(
    (piece) => !pieceGivesImmediateWin(board, piece, squareWins)
  ).length;
}

function scorePlace(state: GivenFourState, index: number): number {
  const piece = state.holding;
  if (piece === null) return -1_000_000;
  if (placementWins(state.board, index, piece, state.squareWins)) {
    return 1_000_000;
  }
  const next = applyGivenFourMove(state, { type: "place", index });
  // 中央より先に「置いたあと安全に渡せる駒が残るか」を優先する
  const safeAfter = countSafeGivePieces(
    next.board,
    next.pool,
    state.squareWins
  );
  let score = safeAfter * 1_000;
  if (safeAfter > 0) score += 50_000;
  score += CENTER.has(index) ? 12 : 0;
  if (next.result?.kind === "draw") score += 5;
  return score;
}

function safeGivePieces(state: GivenFourState): PieceId[] {
  const safe = state.pool.filter(
    (piece) => !pieceGivesImmediateWin(state.board, piece, state.squareWins)
  );
  return safe.length > 0 ? safe : [...state.pool];
}

function scoreGive(state: GivenFourState, piece: PieceId): number {
  if (pieceGivesImmediateWin(state.board, piece, state.squareWins)) {
    return -1_000_000;
  }
  // 渡したあとに相手が置く候補が少ない／中央が埋まりにくい駒をわずかに優遇
  let danger = 0;
  for (const index of emptyCells(state.board)) {
    // 仮に置いたとき、次に残るプール内で即勝ち駒が増えない程度のざっくり評価
    const board = state.board.slice();
    board[index] = piece;
    for (const other of state.pool) {
      if (other === piece) continue;
      if (pieceGivesImmediateWin(board, other, state.squareWins)) danger += 1;
    }
  }
  return 40 - danger;
}

export function chooseMove(
  state: GivenFourState,
  difficulty: CpuDifficulty
): GivenFourMove | null {
  const legal = givenFourMoves(state);
  if (legal.length === 0) return null;

  if (state.phase === "place") {
    const wins = legal.filter(
      (move) =>
        move.type === "place" &&
        state.holding !== null &&
        placementWins(state.board, move.index, state.holding, state.squareWins)
    );
    if (wins.length > 0) return pickRandom(wins);

    if (difficulty === "easy") {
      return pickRandom(legal);
    }

    let best: GivenFourMove | null = null;
    let bestScore = -Infinity;
    for (const move of legal) {
      if (move.type !== "place") continue;
      const score = scorePlace(state, move.index);
      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }
    return best ?? pickRandom(legal);
  }

  // give
  if (difficulty === "easy") {
    return pickRandom(legal);
  }

  const safe = safeGivePieces(state);
  let best: GivenFourMove | null = null;
  let bestScore = -Infinity;
  for (const piece of safe) {
    const score = scoreGive(state, piece);
    if (score > bestScore) {
      bestScore = score;
      best = { type: "give", piece };
    }
  }
  return best ?? pickRandom(legal);
}

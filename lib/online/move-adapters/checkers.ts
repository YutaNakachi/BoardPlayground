import {
  applyCheckersMove,
  checkersMoves,
  checkersPieceCount,
  initialCheckersBoard,
  type Board as CheckersBoard,
  type Player,
} from "@/lib/play/checkers";
import type { MoveAdapter, CheckersState } from "../move-types";

function checkersGameOver(board: CheckersBoard, nextPlayer: Player): Player | null {
  if (
    checkersPieceCount(board, nextPlayer) === 0 ||
    checkersMoves(board, nextPlayer).length === 0
  ) {
    return nextPlayer === 0 ? 1 : 0;
  }
  return null;
}

export const checkersAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      board: initialCheckersBoard(),
      current: firstPlayer,
      lockFrom: null,
      phase: "playing",
      winner: null,
      notice: null,
    };
  },
  apply(state, move) {
    const s = state as CheckersState;
    if (move.type !== "checkers") return { error: "Invalid move type" };
    const legal = checkersMoves(s.board, s.current, s.lockFrom);
    const valid = legal.some(
      (m) =>
        m.from === move.move.from &&
        m.to === move.move.to &&
        m.capture === move.move.capture
    );
    if (!valid) return { error: "Illegal move" };
    const { board: nextBoard, continueFrom } = applyCheckersMove(
      s.board,
      move.move
    );
    if (continueFrom != null) {
      return {
        state: {
          board: nextBoard,
          current: s.current,
          lockFrom: continueFrom,
          phase: "playing",
          winner: null,
          notice: "同じ駒でジャンプを続けてください",
        },
        currentPlayer: s.current,
      };
    }
    const nextPlayer: Player = s.current === 0 ? 1 : 0;
    const winner = checkersGameOver(nextBoard, nextPlayer);
    if (winner !== null) {
      return {
        state: {
          board: nextBoard,
          current: nextPlayer,
          lockFrom: null,
          phase: "game-over",
          winner,
          notice: null,
        },
        currentPlayer: null,
      };
    }
    return {
      state: {
        board: nextBoard,
        current: nextPlayer,
        lockFrom: null,
        phase: "playing",
        winner: null,
        notice: null,
      },
      currentPlayer: nextPlayer,
    };
  },
};

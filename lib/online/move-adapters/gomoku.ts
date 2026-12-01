import type { Player } from "@/lib/play/checkers";
import { emptyGomokuBoard, gomokuBoardFull, gomokuWinner } from "@/lib/play/gomoku";
import type { MoveAdapter, GomokuState } from "../move-types";

export const gomokuAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      board: emptyGomokuBoard(),
      current: firstPlayer,
      phase: "playing",
      winner: null,
    };
  },
  apply(state, move) {
    const s = state as GomokuState;
    if (move.type !== "place") return { error: "Invalid move type" };
    if (s.board[move.index] !== null) return { error: "Cell occupied" };
    const next = s.board.map((cell, i) =>
      i === move.index ? s.current : cell
    );
    const won = gomokuWinner(next);
    if (won !== null) {
      return {
        state: { board: next, current: s.current, phase: "game-over", winner: won },
        currentPlayer: null,
      };
    }
    if (gomokuBoardFull(next)) {
      return {
        state: { board: next, current: s.current, phase: "game-over", winner: "draw" },
        currentPlayer: null,
      };
    }
    const nextPlayer: Player = s.current === 0 ? 1 : 0;
    return {
      state: { board: next, current: nextPlayer, phase: "playing", winner: null },
      currentPlayer: nextPlayer,
    };
  },
};

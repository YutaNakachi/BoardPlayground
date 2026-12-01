import type { Player } from "@/lib/play/checkers";
import {
  dropGravityFour,
  emptyGravityFourBoard,
  gravityFourBoardFull,
  gravityFourWinner,
} from "@/lib/play/gravity-four";
import type { MoveAdapter, GravityFourState } from "../move-types";

export const gravityFourAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      board: emptyGravityFourBoard(),
      current: firstPlayer,
      phase: "playing",
      winner: null,
    };
  },
  apply(state, move) {
    const s = state as GravityFourState;
    if (move.type !== "drop") return { error: "Invalid move type" };
    const next = dropGravityFour(s.board, move.col, s.current);
    if (!next) return { error: "Illegal move" };
    const won = gravityFourWinner(next);
    if (won !== null) {
      return {
        state: { board: next, current: s.current, phase: "game-over", winner: won },
        currentPlayer: null,
      };
    }
    if (gravityFourBoardFull(next)) {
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

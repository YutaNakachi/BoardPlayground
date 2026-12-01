import type { Player } from "@/lib/play/checkers";
import { emptyHexBoard, hexWinner } from "@/lib/play/hex";
import type { MoveAdapter, HexState } from "../move-types";

export const hexAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      board: emptyHexBoard(),
      current: firstPlayer,
      phase: "playing",
      winner: null,
    };
  },
  apply(state, move) {
    const s = state as HexState;
    if (move.type !== "place") return { error: "Invalid move type" };
    if (s.board[move.index] !== null) return { error: "Cell occupied" };
    const next = s.board.map((cell, i) => (i === move.index ? s.current : cell));
    const won = hexWinner(next);
    if (won !== null) {
      return {
        state: { board: next, current: s.current, phase: "game-over", winner: won },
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

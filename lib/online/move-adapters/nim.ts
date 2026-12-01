import type { Player } from "@/lib/play/checkers";
import { initialNim, nimOver, takeNim } from "@/lib/play/nim";
import type { MoveAdapter, NimState } from "../move-types";

export const nimAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      heaps: initialNim(),
      current: firstPlayer,
      phase: "playing",
      winner: null,
    };
  },
  apply(state, move) {
    const s = state as NimState;
    if (move.type !== "nim") return { error: "Invalid move type" };
    const next = takeNim(s.heaps, move.heapIndex, move.count);
    if (!next) return { error: "Illegal move" };
    if (nimOver(next)) {
      return {
        state: {
          heaps: next,
          current: s.current,
          phase: "game-over",
          winner: s.current,
        },
        currentPlayer: null,
      };
    }
    const nextPlayer: Player = s.current === 0 ? 1 : 0;
    return {
      state: { heaps: next, current: nextPlayer, phase: "playing", winner: null },
      currentPlayer: nextPlayer,
    };
  },
};

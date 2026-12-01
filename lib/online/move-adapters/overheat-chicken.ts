import { createOverheat, endTurn, isChipSize, placeChip } from "@/lib/play/overheat-chicken";
import type { MoveAdapter, OverheatOnlineState } from "../move-types";

export const overheatChickenAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return { ...createOverheat(firstPlayer), phase: "playing" };
  },
  apply(state, move) {
    const s = state as OverheatOnlineState;
    if (move.type === "overheat-place") {
      if (!isChipSize(move.size)) return { error: "Invalid move type" };
      const next = placeChip(s, move.size);
      if (!next) return { error: "Illegal move" };
      if (next.winner !== null) {
        return {
          state: { ...next, phase: "game-over" },
          currentPlayer: null,
        };
      }
      return {
        state: { ...next, phase: "playing" },
        currentPlayer: next.current,
      };
    }
    if (move.type === "overheat-end") {
      const next = endTurn(s);
      if (!next) return { error: "Illegal move" };
      return {
        state: { ...next, phase: "playing" },
        currentPlayer: next.current,
      };
    }
    return { error: "Invalid move type" };
  },
};

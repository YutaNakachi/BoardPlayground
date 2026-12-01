import { drawDotsBoxesEdge, initialDotsBoxes, type Edge } from "@/lib/play/dots-and-boxes";
import { parseDotsBoxesSize } from "../game-options";
import type { MoveAdapter, DotsBoxesOnlineState } from "../move-types";

export const dotsAndBoxesAdapter: MoveAdapter = {
  create({ firstPlayer, gameOptions }) {
    const size = parseDotsBoxesSize(gameOptions);
    const base = initialDotsBoxes(size);
    return {
      ...base,
      current: firstPlayer,
      phase: "playing",
    };
  },
  apply(state, move) {
    const s = state as DotsBoxesOnlineState;
    if (move.type !== "dots-boxes") return { error: "Invalid move type" };
    const edge: Edge = { kind: move.kind, row: move.row, col: move.col };
    const next = drawDotsBoxesEdge(s, edge);
    if (!next) return { error: "Illegal move" };
    if (next.over) {
      return {
        state: { ...next, phase: "game-over" },
        currentPlayer: null,
      };
    }
    return {
      state: { ...next, phase: "playing" },
      currentPlayer: next.current,
    };
  },
};

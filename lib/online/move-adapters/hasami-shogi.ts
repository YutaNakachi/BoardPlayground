import {
  applyHasamiShogiMove,
  hasamiShogiMoves,
  initialHasamiShogi,
  SIZE,
} from "@/lib/play/hasami-shogi";
import { isBoardIndex } from "../move-validation";
import type { HasamiShogiOnlineState, MoveAdapter, MovePayload } from "../move-types";

const CELL_COUNT = SIZE * SIZE;

function parseHasamiMove(
  move: MovePayload
): { from: number; to: number } | null {
  if (move.type !== "hasami-shogi") return null;
  if (!isBoardIndex(move.from, CELL_COUNT) || !isBoardIndex(move.to, CELL_COUNT)) {
    return null;
  }
  return { from: move.from, to: move.to };
}

export const hasamiShogiAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      ...initialHasamiShogi(),
      current: firstPlayer,
      phase: "playing",
    };
  },
  apply(state, move) {
    const s = state as HasamiShogiOnlineState;
    if (s.phase === "game-over") return { error: "Game is over" };
    const parsed = parseHasamiMove(move);
    if (!parsed) return { error: "Invalid move" };
    const { phase: _phase, ...core } = s;
    const legal = hasamiShogiMoves(core, parsed.from);
    if (!legal.some((m) => m.from === parsed.from && m.to === parsed.to)) {
      return { error: "Illegal move" };
    }
    const nextCore = applyHasamiShogiMove(core, parsed);
    if (nextCore === core) return { error: "Illegal move" };
    if (nextCore.result) {
      return {
        state: { ...nextCore, phase: "game-over" },
        currentPlayer: null,
      };
    }
    return {
      state: { ...nextCore, phase: "playing" },
      currentPlayer: nextCore.current,
    };
  },
};

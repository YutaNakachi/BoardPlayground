import {
  applyHasamiShogiMove,
  hasamiShogiMoves,
  initialHasamiShogi,
} from "@/lib/play/hasami-shogi";
import type { HasamiShogiOnlineState, MoveAdapter } from "../move-types";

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
    if (move.type !== "hasami-shogi") return { error: "Invalid move type" };
    const { phase: _phase, ...core } = s;
    const legal = hasamiShogiMoves(core);
    if (!legal.some((m) => m.from === move.from && m.to === move.to)) {
      return { error: "Illegal move" };
    }
    const nextCore = applyHasamiShogiMove(core, {
      from: move.from,
      to: move.to,
    });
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

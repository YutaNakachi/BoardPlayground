import {
  applyFiveFormsMove,
  dealFiveForms,
  fiveFormsMoves,
  initialFiveForms,
  type Move as FiveFormsMove,
} from "@/lib/play/five-forms";
import type { FiveFormsOnlineState, MoveAdapter, MovePayload } from "../move-types";

function parseFiveFormsMove(move: MovePayload): FiveFormsMove | null {
  if (move.type !== "five-forms") return null;
  return move.move;
}

function sameMove(a: FiveFormsMove, b: FiveFormsMove): boolean {
  if (a.type !== b.type || a.cardIndex !== b.cardIndex) return false;
  if (a.type === "play" && b.type === "play") {
    return a.from === b.from && a.to === b.to;
  }
  return a.type === "pass" && b.type === "pass";
}

export const fiveFormsAdapter: MoveAdapter = {
  create() {
    const base = initialFiveForms(dealFiveForms());
    return {
      ...base,
      phase: "playing" as const,
    };
  },
  apply(state, move) {
    const s = state as FiveFormsOnlineState;
    if (s.phase === "game-over") return { error: "Game is over" };
    const parsed = parseFiveFormsMove(move);
    if (!parsed) return { error: "Invalid move type" };
    const { phase: _phase, ...core } = s;
    const legal = fiveFormsMoves(core);
    if (!legal.some((m) => sameMove(m, parsed))) {
      return { error: "Illegal move" };
    }
    const nextCore = applyFiveFormsMove(core, parsed);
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

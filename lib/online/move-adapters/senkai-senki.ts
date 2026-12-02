import {
  applySenkaiAction,
  initialSenkaiSenki,
  legalActionsForPiece,
  type SenkaiAction,
} from "@/lib/play/senkai-senki";
import type { MoveAdapter, SenkaiSenkiOnlineState } from "../move-types";

function sameSenkaiAction(a: SenkaiAction, b: SenkaiAction): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "move" && b.kind === "move") return a.to === b.to;
  if (a.kind === "shoot" && b.kind === "shoot") return true;
  if (a.kind === "rotate" && b.kind === "rotate") return a.facing === b.facing;
  return false;
}

export const senkaiSenkiAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    const base = initialSenkaiSenki();
    return {
      ...base,
      current: firstPlayer,
      phase: "playing",
    };
  },
  apply(state, move) {
    const s = state as SenkaiSenkiOnlineState;
    if (s.phase === "game-over") return { error: "Game is over" };
    if (move.type !== "senkai-senki") return { error: "Invalid move type" };
    const { phase: _phase, ...core } = s;
    const legal = legalActionsForPiece(core, move.pieceId);
    if (!legal.some((a) => sameSenkaiAction(a, move.action))) {
      return { error: "Illegal move" };
    }
    const next = applySenkaiAction(core, move.pieceId, move.action);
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
  },
};

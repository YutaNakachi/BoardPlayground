import {
  applySenkaiAction,
  initialSenkaiSenki,
  legalActionsForPiece,
  SS_COLS,
  SS_ROWS,
  type Facing,
  type SenkaiAction,
} from "@/lib/play/senkai-senki";
import { isBoardIndex, isFiniteInt } from "../move-validation";
import type { MoveAdapter, MovePayload, SenkaiSenkiOnlineState } from "../move-types";

const CELL_COUNT = SS_COLS * SS_ROWS;

function isFacing(value: unknown): value is Facing {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function parseSenkaiAction(raw: unknown): SenkaiAction | null {
  if (!raw || typeof raw !== "object") return null;
  const action = raw as { kind?: unknown; to?: unknown; facing?: unknown };
  if (action.kind === "shoot") return { kind: "shoot" };
  if (action.kind === "move") {
    if (!isBoardIndex(action.to, CELL_COUNT)) return null;
    return { kind: "move", to: action.to };
  }
  if (action.kind === "rotate") {
    if (!isFacing(action.facing)) return null;
    return { kind: "rotate", facing: action.facing };
  }
  return null;
}

function parseSenkaiMove(
  move: MovePayload
): { pieceId: number; action: SenkaiAction } | null {
  if (move.type !== "senkai-senki") return null;
  if (!isFiniteInt(move.pieceId) || move.pieceId < 0) return null;
  const action = parseSenkaiAction(move.action);
  if (!action) return null;
  return { pieceId: move.pieceId, action };
}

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
    const parsed = parseSenkaiMove(move);
    if (!parsed) return { error: "Invalid move" };
    const { phase: _phase, ...core } = s;
    if (!core.pieces[parsed.pieceId]) return { error: "Illegal move" };
    const legal = legalActionsForPiece(core, parsed.pieceId);
    if (!legal.some((a) => sameSenkaiAction(a, parsed.action))) {
      return { error: "Illegal move" };
    }
    const next = applySenkaiAction(core, parsed.pieceId, parsed.action);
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

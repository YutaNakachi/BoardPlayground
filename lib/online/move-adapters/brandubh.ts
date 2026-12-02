import {
  applyBrandubhMove,
  brandubhMoves,
  initialBrandubh,
  SIZE,
} from "@/lib/play/brandubh";
import {
  parseAttackSeat,
  roleForAttackSeat,
  seatForAttackRole,
  type AttackSeat,
} from "../game-options";
import { isBoardIndex } from "../move-validation";
import type { BrandubhOnlineState, MoveAdapter, MovePayload } from "../move-types";

const CELL_COUNT = SIZE * SIZE;

function brandubhAttackSeatForState(
  state: BrandubhOnlineState,
  gameOptions?: unknown
): AttackSeat {
  if (state.attackSeat === 0 || state.attackSeat === 1) {
    return state.attackSeat;
  }
  return parseAttackSeat(gameOptions);
}

function parseBrandubhMove(
  move: MovePayload
): { from: number; to: number } | null {
  if (move.type !== "brandubh") return null;
  if (!isBoardIndex(move.from, CELL_COUNT) || !isBoardIndex(move.to, CELL_COUNT)) {
    return null;
  }
  return { from: move.from, to: move.to };
}

export const brandubhAdapter: MoveAdapter = {
  create({ gameOptions }) {
    const base = initialBrandubh();
    return {
      board: base.board,
      current: base.current,
      ply: base.ply,
      attackSeat: parseAttackSeat(gameOptions),
      phase: "playing",
      winner: null,
      winReason: null,
    };
  },
  apply(state, move, { gameOptions }) {
    const s = state as BrandubhOnlineState;
    const attackSeat = brandubhAttackSeatForState(s, gameOptions);
    if (s.phase === "game-over") return { error: "Game is over" };
    const parsed = parseBrandubhMove(move);
    if (!parsed) return { error: "Invalid move" };
    const core = {
      board: s.board,
      current: s.current,
      ply: s.ply,
      result: null,
    };
    const legal = brandubhMoves(core, parsed.from);
    if (!legal.some((m) => m.from === parsed.from && m.to === parsed.to)) {
      return { error: "Illegal move" };
    }
    const next = applyBrandubhMove(core, parsed);
    if (next === core) return { error: "Illegal move" };
    if (next.result) {
      return {
        state: {
          board: next.board,
          current: next.current,
          ply: next.ply,
          attackSeat,
          phase: "game-over",
          winner: next.result.winner,
          winReason: next.result.reason,
        },
        currentPlayer: null,
      };
    }
    return {
      state: {
        board: next.board,
        current: next.current,
        ply: next.ply,
        attackSeat,
        phase: "playing",
        winner: null,
        winReason: null,
      },
      currentPlayer: seatForAttackRole(next.current, attackSeat),
    };
  },
  canMove(state, seatIndex, gameOptions) {
    const s = state as BrandubhOnlineState;
    if (s.phase === "game-over") return false;
    const attackSeat = brandubhAttackSeatForState(s, gameOptions);
    return roleForAttackSeat(seatIndex, attackSeat) === s.current;
  },
};

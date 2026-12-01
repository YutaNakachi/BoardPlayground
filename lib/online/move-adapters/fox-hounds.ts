import { type HoundsSeat, parseHoundsSeat, roleForSeat, seatForRole } from "../game-options";
import { applyFoxHoundsMove, foxHoundsWinner, initialFoxHounds } from "@/lib/play/fox-hounds";
import type { MoveAdapter, FoxHoundsOnlineState } from "../move-types";

function foxHoundsSeatForState(
  state: FoxHoundsOnlineState,
  gameOptions?: unknown
): HoundsSeat {
  if (state.houndsSeat === 0 || state.houndsSeat === 1) {
    return state.houndsSeat;
  }
  return parseHoundsSeat(gameOptions);
}

export const foxHoundsAdapter: MoveAdapter = {
  create({ gameOptions }) {
    const base = initialFoxHounds();
    return {
      board: base.board,
      current: base.current,
      stallTurns: base.stallTurns,
      houndsSeat: parseHoundsSeat(gameOptions),
      phase: "playing",
      winner: null,
      winReason: null,
    };
  },
  apply(state, move, { gameOptions }) {
    const s = state as FoxHoundsOnlineState;
    const houndsSeat = foxHoundsSeatForState(s, gameOptions);
    if (move.type !== "fox-hounds") return { error: "Invalid move type" };
    const next = applyFoxHoundsMove(s, move.from, move.to);
    if (!next) return { error: "Illegal move" };
    const outcome = foxHoundsWinner(next, next.current);
    if (outcome) {
      return {
        state: {
          board: next.board,
          current: next.current,
          stallTurns: next.stallTurns,
          houndsSeat,
          phase: "game-over",
          winner: outcome.winner,
          winReason: outcome.reason,
        },
        currentPlayer: null,
      };
    }
    const nextRole = next.current;
    return {
      state: {
        board: next.board,
        current: nextRole,
        stallTurns: next.stallTurns,
        houndsSeat,
        phase: "playing",
        winner: null,
        winReason: null,
      },
      currentPlayer: seatForRole(nextRole, houndsSeat),
    };
  },
  canMove(state, seatIndex, gameOptions) {
    const s = state as FoxHoundsOnlineState;
    const houndsSeat = foxHoundsSeatForState(s, gameOptions);
    return roleForSeat(seatIndex, houndsSeat) === s.current;
  },
};

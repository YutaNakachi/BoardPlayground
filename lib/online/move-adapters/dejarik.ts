import {
  applyDejarikAttack,
  applyDejarikMove,
  applyPlacement,
  endScoutTurn,
  initialDejarik,
  placementPlayer,
} from "@/lib/play/dejarik/state";
import type { MoveAdapter, DejarikOnlineState } from "../move-types";

/** 手番の seat（配置中は placementPlayer、対局中は current） */
export function dejarikTurnSeat(state: DejarikOnlineState): number | null {
  if (state.phase === "game-over") return null;
  if (state.phase === "placement") {
    return placementPlayer(state.placementStep, state.firstPlayer);
  }
  return state.current;
}

export const dejarikAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return initialDejarik(firstPlayer);
  },
  apply(state, move) {
    const s = state as DejarikOnlineState;
    let next: DejarikOnlineState | null = null;
    if (move.type === "dejarik-place") {
      if (s.phase !== "placement") return { error: "Invalid move type" };
      next = applyPlacement(s, move.creature, move.cell);
    } else if (move.type === "dejarik-move") {
      if (s.phase !== "playing") return { error: "Invalid move type" };
      next = applyDejarikMove(s, move.pieceId, move.to);
    } else if (move.type === "dejarik-attack") {
      if (s.phase !== "playing") return { error: "Invalid move type" };
      next = applyDejarikAttack(s, move.pieceId, move.to);
    } else if (move.type === "dejarik-scout-end") {
      if (s.phase !== "playing") return { error: "Invalid move type" };
      next = endScoutTurn(s);
    } else {
      return { error: "Invalid move type" };
    }
    if (!next) return { error: "Illegal move" };
    if (next.phase === "game-over") {
      return {
        state: next,
        currentPlayer: null,
      };
    }
    const seat = dejarikTurnSeat(next);
    return {
      state: next,
      currentPlayer: seat,
    };
  },
  canMove(state, seatIndex) {
    return dejarikTurnSeat(state as DejarikOnlineState) === seatIndex;
  },
};

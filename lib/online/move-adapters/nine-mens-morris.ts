import {
  clickMorris,
  initialMorrisState,
  MORRIS_POINTS,
  type MorrisState,
} from "@/lib/play/nine-mens-morris";
import { isBoardIndex } from "../move-validation";
import type { MoveAdapter, MovePayload, NineMensMorrisOnlineState } from "../move-types";

export type MorrisStep = "place" | "move" | "remove";

export function morrisStepFromCore(state: MorrisState): MorrisStep {
  if (state.removing) return "remove";
  if (state.toPlace[state.current] > 0) return "place";
  return "move";
}

export function toMorrisCore(state: NineMensMorrisOnlineState): MorrisState {
  const { step, phase: _phase, ...rest } = state;
  return {
    ...rest,
    removing: step === "remove",
  };
}

export function fromMorrisCore(state: MorrisState): NineMensMorrisOnlineState {
  return {
    ...state,
    step: morrisStepFromCore(state),
    phase: state.over || state.winners.length > 0 ? "game-over" : "playing",
  };
}

function parseMorrisPoint(move: MovePayload): number | null {
  if (move.type !== "nine-mens-morris") return null;
  if (!isBoardIndex(move.point, MORRIS_POINTS)) return null;
  return move.point;
}

export const nineMensMorrisAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return fromMorrisCore({
      ...initialMorrisState(),
      current: firstPlayer,
    });
  },
  apply(state, move) {
    const s = state as NineMensMorrisOnlineState;
    if (s.phase === "game-over") return { error: "Game is over" };
    const point = parseMorrisPoint(move);
    if (point === null) return { error: "Invalid move" };
    const core = toMorrisCore(s);
    const nextCore = clickMorris(core, point);
    if (nextCore === core) return { error: "Illegal move" };
    const next = fromMorrisCore(nextCore);
    return {
      state: next,
      currentPlayer: next.phase === "game-over" ? null : next.current,
    };
  },
};

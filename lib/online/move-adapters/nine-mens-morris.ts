import {
  clickMorris,
  initialMorrisState,
  type MorrisState,
} from "@/lib/play/nine-mens-morris";
import type { MoveAdapter, NineMensMorrisOnlineState } from "../move-types";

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
    if (move.type !== "nine-mens-morris") return { error: "Invalid move type" };
    const core = toMorrisCore(s);
    const nextCore = clickMorris(core, move.point);
    if (nextCore === core) return { error: "Illegal move" };
    const next = fromMorrisCore(nextCore);
    return {
      state: next,
      currentPlayer: next.phase === "game-over" ? null : next.current,
    };
  },
};

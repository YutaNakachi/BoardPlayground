import {
  applyGivenFourMove,
  CELL_COUNT,
  givenFourMoves,
  initialGivenFour,
  PIECE_COUNT,
  type GivenFourMove,
  type GivenFourState,
} from "@/lib/play/given-four";
import { parseSquareWins } from "../game-options";
import { isBoardIndex, isFiniteInt } from "../move-validation";
import type { GivenFourOnlineState, MoveAdapter, MovePayload } from "../move-types";

export function toGivenFourCore(state: GivenFourOnlineState): GivenFourState {
  return {
    board: state.board,
    pool: state.pool,
    holding: state.holding,
    phase: state.step,
    current: state.current,
    squareWins: state.squareWins,
    result: state.result,
    ply: state.ply,
  };
}

export function fromGivenFourCore(state: GivenFourState): GivenFourOnlineState {
  return {
    board: state.board,
    pool: state.pool,
    holding: state.holding,
    step: state.phase,
    current: state.current,
    squareWins: state.squareWins,
    result: state.result,
    ply: state.ply,
    phase: state.result ? "game-over" : "playing",
  };
}

function parseGivenFourMove(move: MovePayload): GivenFourMove | null {
  if (move.type === "place") {
    if (!isBoardIndex(move.index, CELL_COUNT)) return null;
    return { type: "place", index: move.index };
  }
  if (move.type === "give") {
    if (!isFiniteInt(move.piece) || move.piece < 0 || move.piece >= PIECE_COUNT) {
      return null;
    }
    return { type: "give", piece: move.piece };
  }
  return null;
}

export const givenFourAdapter: MoveAdapter = {
  create({ firstPlayer, gameOptions }) {
    const squareWins = parseSquareWins(gameOptions);
    return fromGivenFourCore(
      initialGivenFour({
        firstPlayer,
        squareWins,
      })
    );
  },
  apply(state, move) {
    const s = state as GivenFourOnlineState;
    if (s.phase === "game-over") return { error: "Game is over" };
    const parsed = parseGivenFourMove(move);
    if (!parsed) return { error: "Invalid move" };
    const core = toGivenFourCore(s);
    const legal = givenFourMoves(core);
    const ok = legal.some((m) =>
      m.type === "place" && parsed.type === "place"
        ? m.index === parsed.index
        : m.type === "give" && parsed.type === "give"
          ? m.piece === parsed.piece
          : false
    );
    if (!ok) return { error: "Illegal move" };
    const nextCore = applyGivenFourMove(core, parsed);
    if (nextCore === core) return { error: "Illegal move" };
    const next = fromGivenFourCore(nextCore);
    return {
      state: next,
      currentPlayer: next.phase === "game-over" ? null : next.current,
    };
  },
};

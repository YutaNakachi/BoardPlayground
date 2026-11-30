import type { Player } from "@/lib/play/checkers";
import { initialMancala, sowMancala, type Player as MancalaPlayer } from "@/lib/play/mancala";
import type { MoveAdapter, MancalaLastMove, MancalaState } from "../move-types";

function mancalaWinner(pits: number[]): Player | "draw" {
  const p0 = pits[6];
  const p1 = pits[13];
  if (p0 > p1) return 0;
  if (p1 > p0) return 1;
  return "draw";
}

export const mancalaAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      pits: initialMancala(),
      current: firstPlayer,
      notice: null,
      phase: "playing",
      winner: null,
      lastMove: null,
    };
  },
  apply(state, move, { seatIndex }) {
    const s = state as MancalaState;
    if (move.type !== "mancala") return { error: "Invalid move type" };
    const result = sowMancala(s.pits, s.current as MancalaPlayer, move.pit);
    if (!result) return { error: "Illegal move" };
    const lastMove: MancalaLastMove = { seat: seatIndex, pit: move.pit };
    if (result.over) {
      const winner = mancalaWinner(result.pits);
      return {
        state: {
          pits: result.pits,
          current: s.current,
          notice: null,
          phase: "game-over",
          winner,
          lastMove,
        },
        currentPlayer: null,
      };
    }
    if (result.extraTurn) {
      return {
        state: {
          pits: result.pits,
          current: s.current,
          notice: "最後の石が自分のゴールに入ったので、もう一度",
          phase: "playing",
          winner: null,
          lastMove,
        },
        currentPlayer: s.current,
      };
    }
    const nextPlayer: Player = s.current === 0 ? 1 : 0;
    const notice = result.captured ? "向かいの石を取りました" : null;
    return {
      state: {
        pits: result.pits,
        current: nextPlayer,
        notice,
        phase: "playing",
        winner: null,
        lastMove,
      },
      currentPlayer: nextPlayer,
    };
  },
};

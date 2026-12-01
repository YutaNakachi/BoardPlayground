import type { Player } from "@/lib/play/checkers";
import {
  applyMiniShogiMove,
  initialMiniShogiState,
  miniShogiMoves,
  miniShogiPositionKey,
  miniShogiStatus,
  sameMiniShogiMove,
} from "@/lib/play/mini-shogi";
import type { MoveAdapter, MiniShogiOnlineState } from "../move-types";

function miniShogiWinnerFromStatus(
  status: ReturnType<typeof miniShogiStatus>
): Player | null {
  if (status.kind === "playing") return null;
  if (status.kind === "repetition") return 1;
  return status.winner;
}

export const miniShogiAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    let base = initialMiniShogiState();
    if (firstPlayer !== base.current) {
      base = { ...base, current: firstPlayer };
      const key = miniShogiPositionKey(base);
      base = { ...base, positionCounts: { [key]: 1 } };
    }
    return { ...base, phase: "playing", winner: null };
  },
  apply(state, move) {
    const s = state as MiniShogiOnlineState;
    if (move.type !== "mini-shogi") return { error: "Invalid move type" };
    const legal = miniShogiMoves(s);
    if (!legal.some((m) => sameMiniShogiMove(m, move.move))) {
      return { error: "Illegal move" };
    }
    const { phase: _phase, winner: _winner, ...core } = s;
    const nextCore = applyMiniShogiMove(core, move.move);
    const status = miniShogiStatus(nextCore);
    const winner = miniShogiWinnerFromStatus(status);
    if (winner !== null) {
      return {
        state: {
          ...nextCore,
          phase: "game-over",
          winner,
        },
        currentPlayer: null,
      };
    }
    const nextPlayer = nextCore.current;
    return {
      state: {
        ...nextCore,
        phase: "playing",
        winner: null,
      },
      currentPlayer: nextPlayer,
    };
  },
};

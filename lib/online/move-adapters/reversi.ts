import {
  initialReversiBoard,
  playReversiMove,
  reversiCounts,
  reversiNextPlayer,
} from "@/lib/play/reversi";
import type { MoveAdapter, ReversiState } from "../move-types";

export const reversiAdapter: MoveAdapter = {
  create({ firstPlayer }) {
    return {
      board: initialReversiBoard(),
      current: firstPlayer,
      passNotice: null,
      phase: "playing",
    };
  },
  apply(state, move) {
    const s = state as ReversiState;
    if (move.type !== "place") return { error: "Invalid move type" };
    const nextBoard = playReversiMove(s.board, move.index, s.current);
    if (!nextBoard) return { error: "Illegal move" };
    const nextPlayer = reversiNextPlayer(nextBoard, s.current);
    if (nextPlayer === null) {
      const counts = reversiCounts(nextBoard);
      return {
        state: {
          board: nextBoard,
          current: s.current,
          passNotice: null,
          phase: "game-over",
          counts,
        },
        currentPlayer: null,
      };
    }
    const passNotice =
      nextPlayer === s.current
        ? `プレイヤー${s.current === 0 ? 2 : 1}は置ける場所がないためパス`
        : null;
    return {
      state: {
        board: nextBoard,
        current: nextPlayer,
        passNotice,
        phase: "playing",
      },
      currentPlayer: nextPlayer,
    };
  },
};

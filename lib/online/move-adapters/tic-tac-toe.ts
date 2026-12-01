import type { Player } from "@/lib/play/checkers";
import {
  applyTttPlace,
  emptyTttBoard,
  emptyTttHistories,
  tttBoardFull,
  tttWinner,
} from "@/lib/play/tic-tac-toe";
import { parseTicTacToeGameOptions } from "../game-options";
import type { MoveAdapter, TttState } from "../move-types";

export const ticTacToeAdapter: MoveAdapter = {
  create({ firstPlayer, gameOptions }) {
    const { mode } = parseTicTacToeGameOptions(gameOptions);
    return {
      board: emptyTttBoard(),
      current: firstPlayer,
      phase: "playing",
      winner: null,
      mode,
      histories: emptyTttHistories(),
    };
  },
  apply(state, move) {
    const s = state as TttState;
    const mode = s.mode ?? "classic";
    const histories = s.histories ?? emptyTttHistories();
    if (move.type !== "place") return { error: "Invalid move type" };
    const placed = applyTttPlace(s.board, histories, move.index, s.current, mode);
    if (!placed) return { error: "Illegal move" };
    const { board: next, histories: nextHistories } = placed;
    const won = tttWinner(next);
    if (won !== null) {
      return {
        state: {
          board: next,
          current: s.current,
          phase: "game-over",
          winner: won,
          mode,
          histories: nextHistories,
        },
        currentPlayer: null,
      };
    }
    if (mode === "classic" && tttBoardFull(next)) {
      return {
        state: {
          board: next,
          current: s.current,
          phase: "game-over",
          winner: "draw",
          mode,
          histories: nextHistories,
        },
        currentPlayer: null,
      };
    }
    const nextPlayer: Player = s.current === 0 ? 1 : 0;
    return {
      state: {
        board: next,
        current: nextPlayer,
        phase: "playing",
        winner: null,
        mode,
        histories: nextHistories,
      },
      currentPlayer: nextPlayer,
    };
  },
};

import { chooseLineMove, type LineGame } from "@/lib/play/cpu/line-search";
import type { CpuLevels } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  GF_COLS,
  GF_ROWS,
  GF_WIN,
  gfDropRow,
  gfIndex,
  type Board,
  type Player,
} from "@/lib/play/gravity-four";

const LEVELS: CpuLevels = {
  easy: { depth: 1, ms: 200, blunder: 0.25 },
  normal: { depth: 4, ms: 300 },
  hard: { depth: 42, ms: 600 },
};

const GAME: LineGame = {
  cols: GF_COLS,
  rows: GF_ROWS,
  winLength: GF_WIN,
  playable: (cells) =>
    Array.from({ length: GF_COLS }, (_, col) => {
      const row = gfDropRow(cells as Board, col);
      return row === null ? [] : [gfIndex(row, col)];
    }).flat(),
  width: GF_COLS,
  lineScores: [0, 1, 6, 30, 0],
};

export function chooseGravityFourMove(
  board: Board,
  current: Player,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): number | null {
  if (current !== cpuPlayer) return null;
  const cell = chooseLineMove(GAME, board, cpuPlayer, LEVELS[difficulty]);
  return cell === null ? null : cell % GF_COLS;
}

import { chooseLineMove, type LineGame } from "@/lib/play/cpu/line-search";
import type { CpuLevels } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { GOMOKU_SIZE, type Board, type Player } from "@/lib/play/gomoku";

const LEVELS: CpuLevels = {
  easy: { depth: 1, ms: 200, blunder: 0.25 },
  normal: { depth: 2, ms: 300 },
  hard: { depth: 8, ms: 600 },
};

/** 石のまわり2マス以内の空きマス */
function nearStones(cells: Readonly<Board>): number[] {
  const near = new Set<number>();
  cells.forEach((stone, index) => {
    if (stone === null) return;
    const row = Math.floor(index / GOMOKU_SIZE);
    const col = index % GOMOKU_SIZE;
    for (let r = Math.max(0, row - 2); r <= Math.min(GOMOKU_SIZE - 1, row + 2); r++) {
      for (let c = Math.max(0, col - 2); c <= Math.min(GOMOKU_SIZE - 1, col + 2); c++) {
        const cell = r * GOMOKU_SIZE + c;
        if (cells[cell] === null) near.add(cell);
      }
    }
  });
  if (near.size > 0) return [...near];
  return cells.flatMap((stone, index) => (stone === null ? [index] : []));
}

const GAME: LineGame = {
  cols: GOMOKU_SIZE,
  rows: GOMOKU_SIZE,
  winLength: 5,
  playable: nearStones,
  width: 12,
  lineScores: [0, 1, 8, 60, 400, 0],
};

export function chooseGomokuMove(
  board: Board,
  current: Player,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): number | null {
  if (current !== cpuPlayer) return null;
  if (board.every((cell) => cell === null)) return Math.floor(board.length / 2);
  return chooseLineMove(GAME, board, cpuPlayer, LEVELS[difficulty]);
}

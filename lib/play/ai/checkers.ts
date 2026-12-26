import { chooseBySearch, type CpuLevels, type SearchGame } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  applyCheckersMove,
  checkersMoves,
  type Board,
  type CheckersMove,
  type Player,
} from "@/lib/play/checkers";

const LEVELS: CpuLevels = {
  easy: { depth: 1, ms: 200, blunder: 0.3 },
  normal: { depth: 3, ms: 300 },
  hard: { depth: 40, ms: 600 },
};

type Position = { board: Board; player: Player; lock: number | null };

const SIZE = 8;

function evaluateFor(board: Board, me: Player): number {
  let score = 0;
  let mine = 0;
  let theirs = 0;
  const kings: { player: Player; row: number; col: number }[] = [];
  board.forEach((piece, index) => {
    if (!piece) return;
    const row = Math.floor(index / SIZE);
    const col = index % SIZE;
    const advanced = piece.player === 0 ? SIZE - 1 - row : row;
    // 普通の駒は、キングになれる段に近いほど高い。最下段の駒は相手のキングを防ぐ
    let value = piece.king ? 160 : 100 + advanced * 3 + (advanced === 0 ? 8 : 0);
    if (col >= 2 && col <= 5) value += 3;
    score += piece.player === me ? value : -value;
    if (piece.player === me) mine += 1;
    else theirs += 1;
    kings.push({ player: piece.player, row, col });
  });
  // 勝っているほうは、駒を減らし合い、相手に近づくと早く決着する
  if (mine !== theirs && mine + theirs <= 10) {
    const leader = mine > theirs ? me : me === 0 ? 1 : 0;
    let distance = 0;
    for (const a of kings) {
      if (a.player !== leader) continue;
      distance += Math.min(
        ...kings
          .filter((b) => b.player !== leader)
          .map((b) => Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col)))
      );
    }
    const chase = (12 - (mine + theirs)) * 6 - distance * 2;
    score += leader === me ? chase : -chase;
  }
  return score;
}

const GAME: SearchGame<Position, CheckersMove> = {
  player: (position) => position.player,
  moves: ({ board, player, lock }) => checkersMoves(board, player, lock),
  apply: ({ board, player }, move) => {
    const { board: next, continueFrom } = applyCheckersMove(board, move);
    return {
      board: next,
      player: continueFrom !== null ? player : player === 0 ? 1 : 0,
      lock: continueFrom,
    };
  },
  // 動かせる駒がなくなったほうの負け
  winner: ({ player }, moves) => (moves.length > 0 ? null : player === 0 ? 1 : 0),
  evaluate: ({ board }, me) => evaluateFor(board, me),
  unsettled: (_, moves) => moves[0]?.capture !== undefined,
};

export function chooseCheckersMove(
  board: Board,
  current: Player,
  fromLock: number | null,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): CheckersMove | null {
  if (current !== cpuPlayer) return null;
  return chooseBySearch(GAME, { board, player: current, lock: fromLock }, LEVELS[difficulty]);
}

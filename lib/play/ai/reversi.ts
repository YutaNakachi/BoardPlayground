import { chooseBySearch, type CpuLevels, type SearchGame } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  playReversiMove,
  reversiCounts,
  reversiLegalMoves,
  type Board,
  type Player,
} from "@/lib/play/reversi";

const LEVELS: CpuLevels = {
  easy: { depth: 1, ms: 200, blunder: 0.3 },
  normal: { depth: 3, ms: 300 },
  hard: { depth: 60, ms: 700 },
};

/** マスの価値。角は取り返されないので高く、角の隣は相手に角を渡しやすいので低い */
const SQUARE_VALUE = [
  [100, -20, 10, 5, 5, 10, -20, 100],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [10, -2, 3, 1, 1, 3, -2, 10],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [10, -2, 3, 1, 1, 3, -2, 10],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [100, -20, 10, 5, 5, 10, -20, 100],
].flat();

type Position = { board: Board; player: Player; moves: number[] };

const byValue = (a: number, b: number) => SQUARE_VALUE[b]! - SQUARE_VALUE[a]!;

function positionFor(board: Board, player: Player): Position {
  return { board, player, moves: reversiLegalMoves(board, player).sort(byValue) };
}

const GAME: SearchGame<Position, number> = {
  player: (position) => position.player,
  moves: (position) => position.moves,
  apply: ({ board, player }, move) => {
    const next = playReversiMove(board, move, player)!;
    const reply = positionFor(next, player === 0 ? 1 : 0);
    // 相手が置けなければパスして、もう一度自分の番
    return reply.moves.length > 0 ? reply : positionFor(next, player);
  },
  winner: ({ board }, moves) => {
    if (moves.length > 0) return null;
    const [dark, light] = reversiCounts(board);
    return dark === light ? "draw" : dark > light ? 0 : 1;
  },
  evaluate: ({ board, player, moves }, me) => {
    let score = 0;
    board.forEach((stone, index) => {
      if (stone !== null) score += stone === me ? SQUARE_VALUE[index]! : -SQUARE_VALUE[index]!;
    });
    // 置ける場所が多いほど、損な手を強いられにくい
    const theirs = reversiLegalMoves(board, player === 0 ? 1 : 0).length;
    const mobility = moves.length - theirs;
    return score + 8 * (player === me ? mobility : -mobility);
  },
};

export function chooseReversiMove(
  board: Board,
  current: Player,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): number | null {
  if (current !== cpuPlayer) return null;
  return chooseBySearch(GAME, positionFor(board, current), LEVELS[difficulty]);
}

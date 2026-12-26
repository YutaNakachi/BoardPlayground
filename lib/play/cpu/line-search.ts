import { Deadline, WIN_SCORE, deepenRoot, type CpuLevel } from "@/lib/play/cpu/search";
import { pickRandom } from "@/lib/play/cpu/random";
import type { BinaryPlayer } from "@/lib/play/cpu/types";

export type LineGame = {
  cols: number;
  rows: number;
  winLength: number;
  /** 手番の人が置けるマス */
  playable: (cells: readonly (BinaryPlayer | null)[]) => number[];
  /** 1つの局面で読む手の数。良さそうな順にここまで */
  width: number;
  /** 線に並んだ石の数（0〜winLength）ごとの点。相手の石が混じった線は 0 点 */
  lineScores: readonly number[];
};

const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

type Lines = { cells: number[][]; through: number[][] };

const linesCache = new Map<string, Lines>();

/** 勝ちになりうる、winLength 個つながったマスの組を全部並べる */
function linesOf({ cols, rows, winLength }: LineGame): Lines {
  const key = `${cols}x${rows}:${winLength}`;
  const cached = linesCache.get(key);
  if (cached) return cached;
  const cells: number[][] = [];
  const through: number[][] = Array.from({ length: cols * rows }, () => []);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      for (const [dr, dc] of DIRS) {
        const endRow = row + dr * (winLength - 1);
        const endCol = col + dc * (winLength - 1);
        if (endRow >= rows || endCol < 0 || endCol >= cols) continue;
        const line = Array.from(
          { length: winLength },
          (_, k) => (row + dr * k) * cols + col + dc * k
        );
        for (const cell of line) through[cell]!.push(cells.length);
        cells.push(line);
      }
    }
  }
  const lines = { cells, through };
  linesCache.set(key, lines);
  return lines;
}

const other = (player: BinaryPlayer): BinaryPlayer => (player === 0 ? 1 : 0);

/** 「N個並べたら勝ち」のゲーム用の先読み。石を置いた線だけを数え直すので速い */
class LineSearch {
  private readonly cells: (BinaryPlayer | null)[];
  private readonly lines: Lines;
  /** 線ごとの、それぞれの石の数 */
  private readonly counts: [Int8Array, Int8Array];
  /** 先手から見た点 */
  private score = 0;

  constructor(
    private readonly game: LineGame,
    board: readonly (BinaryPlayer | null)[],
    private readonly deadline: Deadline
  ) {
    this.lines = linesOf(game);
    this.cells = board.map(() => null);
    this.counts = [
      new Int8Array(this.lines.cells.length),
      new Int8Array(this.lines.cells.length),
    ];
    board.forEach((stone, cell) => {
      if (stone !== null) this.change(cell, stone, 1);
    });
  }

  private lineScore(line: number): number {
    const a = this.counts[0][line]!;
    const b = this.counts[1][line]!;
    if (a > 0 && b > 0) return 0;
    return this.game.lineScores[a]! - this.game.lineScores[b]!;
  }

  private change(cell: number, player: BinaryPlayer, by: 1 | -1) {
    this.cells[cell] = by === 1 ? player : null;
    for (const line of this.lines.through[cell]!) {
      this.score -= this.lineScore(line);
      this.counts[player][line]! += by;
      this.score += this.lineScore(line);
    }
  }

  completes(cell: number, player: BinaryPlayer): boolean {
    const need = this.game.winLength - 1;
    return this.lines.through[cell]!.some((line) => this.counts[player][line] === need);
  }

  /** このマスに置く価値。自分が伸びる分と、相手を止める分 */
  private promise(cell: number, player: BinaryPlayer): number {
    const { lineScores } = this.game;
    let total = 0;
    for (const line of this.lines.through[cell]!) {
      const mine = this.counts[player][line]!;
      const theirs = this.counts[other(player)][line]!;
      if (theirs === 0) total += lineScores[mine + 1]!;
      if (mine === 0) total += lineScores[theirs + 1]! * 0.8;
    }
    return total;
  }

  /** 読む手。相手が次に勝てるなら、止める手だけ */
  candidates(player: BinaryPlayer): number[] {
    const playable = this.game.playable(this.cells);
    const win = playable.find((cell) => this.completes(cell, player));
    if (win !== undefined) return [win];
    const blocks = playable.filter((cell) => this.completes(cell, other(player)));
    if (blocks.length > 0) return blocks;
    return playable
      .map((cell) => ({ cell, promise: this.promise(cell, player) }))
      .sort((a, b) => b.promise - a.promise)
      .slice(0, this.game.width)
      .map(({ cell }) => cell);
  }

  /** player が指す番の局面を、player から見て採点する */
  private search(
    player: BinaryPlayer,
    depth: number,
    ply: number,
    alpha: number,
    beta: number
  ): number | null {
    if (this.deadline.passed()) return null;
    const moves = this.candidates(player);
    if (moves.length === 0) return 0;
    if (this.completes(moves[0]!, player)) return WIN_SCORE - ply;
    // 止めるしかない手は深さに数えない
    const forced = this.completes(moves[0]!, other(player));
    if (forced && moves.length > 1) return ply + 1 - WIN_SCORE;
    if (depth <= 0 && !(forced && ply < 24)) {
      return player === 0 ? this.score : -this.score;
    }
    let best = -Infinity;
    for (const cell of moves) {
      const score = this.play(cell, player, forced ? depth : depth - 1, ply, alpha, beta);
      if (score === null) return null;
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  /** cell に置いたあとの局面を、置いた人から見て採点する */
  play(
    cell: number,
    player: BinaryPlayer,
    depth: number,
    ply: number,
    alpha: number,
    beta: number
  ): number | null {
    if (this.completes(cell, player)) return WIN_SCORE - ply;
    this.change(cell, player, 1);
    const reply = this.search(other(player), depth, ply + 1, -beta, -alpha);
    this.change(cell, player, -1);
    return reply === null ? null : -reply;
  }
}

export function chooseLineMove(
  game: LineGame,
  board: readonly (BinaryPlayer | null)[],
  player: BinaryPlayer,
  level: CpuLevel
): number | null {
  const search = new LineSearch(game, board, new Deadline(level.ms));
  const moves = search.candidates(player);
  if (level.blunder && Math.random() < level.blunder) {
    // うっかり。相手の勝ち筋を見落とすことはあるが、自分がすぐ勝てる手は見逃さない
    const win = moves.find((cell) => search.completes(cell, player));
    return win ?? pickRandom(game.playable(board));
  }
  return deepenRoot(moves, level.depth, (cell, depth, alpha) =>
    search.play(cell, player, depth - 1, 0, alpha, Infinity)
  );
}

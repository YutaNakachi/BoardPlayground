import { pickRandom } from "@/lib/play/cpu/random";
import type { BinaryPlayer, CpuDifficulty } from "@/lib/play/cpu/types";

export const WIN_SCORE = 1_000_000;

/** 先読みに必要なゲームの情報。手番が続くゲーム（連続取りなど）は player が同じ値を返せばよい */
export type SearchGame<S, M> = {
  player: (state: S) => BinaryPlayer;
  /** 良さそうな手から並べると先読みが速くなる */
  moves: (state: S) => readonly M[];
  apply: (state: S, move: M) => S;
  /** 終局なら勝者（引き分けは "draw"）、続くなら null */
  winner: (state: S, moves: readonly M[]) => BinaryPlayer | "draw" | null;
  /** 途中の局面の良さ。me から見て良いほど大きい */
  evaluate: (state: S, me: BinaryPlayer) => number;
  /** 取り合いの途中など、読みを打ち切ってはいけない局面 */
  unsettled?: (state: S, moves: readonly M[]) => boolean;
};

export type SearchLimits = {
  /** 何手先まで読むか */
  depth: number;
  /** 考える時間の上限。CPU は画面と同じスレッドで動くので、この間は画面が止まる */
  ms: number;
};

export type CpuLevel = SearchLimits & {
  /** 読まずにでたらめな手を選ぶ割合（すぐ勝てる手は見逃さない） */
  blunder?: number;
};

export type CpuLevels = Record<CpuDifficulty, CpuLevel>;

const MAX_EXTENSION = 6;

export class Deadline {
  private readonly end: number;
  constructor(ms: number) {
    this.end = performance.now() + ms;
  }
  passed(): boolean {
    return performance.now() >= this.end;
  }
}

class OutOfTime extends Error {}

function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * 根の手を、1手読み→2手読み…と深くしながら比べる。
 * 時間が来たら、そこまでに読めた中で一番良い手を返す。
 * scoreMove は alpha 以下と分かった手を正確に採点しなくてよい。時間切れは null。
 */
export function deepenRoot<M>(
  rootMoves: readonly M[],
  maxDepth: number,
  scoreMove: (move: M, depth: number, alpha: number) => number | null
): M | null {
  let order = shuffled(rootMoves);
  if (order.length <= 1) return order[0] ?? null;
  let chosen = order[0] as M;

  for (let depth = 1; depth <= maxDepth; depth++) {
    let best: M | null = null;
    let alpha = -Infinity;
    let finished = true;
    for (const move of order) {
      const score = scoreMove(move, depth, alpha);
      if (score === null) {
        finished = false;
        break;
      }
      if (score > alpha) {
        alpha = score;
        best = move;
      }
    }
    // 前回の最善手から順に読むので、途中で時間が来ても、読めた範囲の最善手は前回以上に確か
    if (best !== null) chosen = best;
    if (!finished || Math.abs(alpha) > WIN_SCORE / 2) break;
    order = [chosen, ...order.filter((move) => move !== chosen)];
  }
  return chosen;
}

/** 時間と深さに上限をつけた先読み（反復深化のアルファベータ法） */
export function searchBestMove<S, M>(
  game: SearchGame<S, M>,
  root: S,
  limits: SearchLimits,
  rootMoves: readonly M[] = game.moves(root)
): M | null {
  const me = game.player(root);
  const deadline = new Deadline(limits.ms);

  const search = (state: S, depth: number, ply: number, alpha: number, beta: number): number => {
    if (deadline.passed()) throw new OutOfTime();
    const moves = game.moves(state);
    const won = game.winner(state, moves);
    if (won === "draw") return 0;
    // 勝つなら早く、負けるなら遅く
    if (won !== null) return won === me ? WIN_SCORE - ply : ply - WIN_SCORE;
    if (
      moves.length === 0 ||
      (depth <= 0 && !(depth > -MAX_EXTENSION && game.unsettled?.(state, moves)))
    ) {
      return game.evaluate(state, me);
    }

    const mine = game.player(state) === me;
    let best = mine ? -Infinity : Infinity;
    for (const move of moves) {
      const score = search(game.apply(state, move), depth - 1, ply + 1, alpha, beta);
      if (mine) {
        best = Math.max(best, score);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, score);
        beta = Math.min(beta, best);
      }
      if (alpha >= beta) break;
    }
    return best;
  };

  return deepenRoot(rootMoves, limits.depth, (move, depth, alpha) => {
    try {
      return search(game.apply(root, move), depth - 1, 1, alpha, Infinity);
    } catch (error) {
      if (error instanceof OutOfTime) return null;
      throw error;
    }
  });
}

/** 難易度に応じて1手選ぶ。弱いレベルは、ときどき読まずに指す */
export function chooseBySearch<S, M>(
  game: SearchGame<S, M>,
  root: S,
  level: CpuLevel
): M | null {
  const moves = game.moves(root);
  if (moves.length <= 1) return moves[0] ?? null;
  if (level.blunder && Math.random() < level.blunder) {
    const me = game.player(root);
    const wins = moves.filter((move) => {
      const next = game.apply(root, move);
      return game.winner(next, game.moves(next)) === me;
    });
    return pickRandom(wins.length > 0 ? wins : moves);
  }
  return searchBestMove(game, root, level, moves);
}

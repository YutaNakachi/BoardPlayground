import { pickRandom } from "@/lib/play/cpu/random";
import { Deadline, WIN_SCORE, type CpuLevels } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  applyHexSwap,
  declineHexSwap,
  HEX_CELLS,
  HEX_SIZE,
  hexCoord,
  hexNeighborIndices,
  placeHexStone,
  stoneForPlayer,
  type Board,
  type HexState,
  type Player,
  type Stone,
} from "@/lib/play/hex";

const LEVELS: CpuLevels = {
  easy: { depth: 1, ms: 200, blunder: 0.35 },
  normal: { depth: 1, ms: 300 },
  hard: { depth: 2, ms: 700 },
};

/** 上級が相手の返事まで読む手の数 */
const HARD_WIDTH = 14;
const FAR = 99;

const NEIGHBORS = Array.from({ length: HEX_CELLS }, (_, index) => hexNeighborIndices(index));

/** 赤は上下、青は左右の辺をつなぐ。side 0 が始まりの辺、1 が反対の辺 */
function onEdge(cell: number, stone: Stone, side: 0 | 1): boolean {
  const line = stone === 0 ? Math.floor(cell / HEX_SIZE) : cell % HEX_SIZE;
  return line === (side === 0 ? 0 : HEX_SIZE - 1);
}

type Links = {
  /** 空きマスごとの、自分の石をたどって行ける空きマス */
  reach: number[][];
  edges: [boolean[], boolean[]];
  connected: boolean;
};

function linksFor(board: Board, stone: Stone): Links {
  const reach: number[][] = Array.from({ length: HEX_CELLS }, () => []);
  const edges: Links["edges"] = [Array(HEX_CELLS).fill(false), Array(HEX_CELLS).fill(false)];
  const groupOf: number[] = Array(HEX_CELLS).fill(-1);
  const groups: { around: Set<number>; edges: [boolean, boolean] }[] = [];

  for (let start = 0; start < HEX_CELLS; start++) {
    if (board[start] !== stone || groupOf[start] !== -1) continue;
    const group = { around: new Set<number>(), edges: [false, false] as [boolean, boolean] };
    const stack = [start];
    groupOf[start] = groups.length;
    while (stack.length > 0) {
      const cell = stack.pop()!;
      if (onEdge(cell, stone, 0)) group.edges[0] = true;
      if (onEdge(cell, stone, 1)) group.edges[1] = true;
      for (const next of NEIGHBORS[cell]!) {
        if (board[next] === null) group.around.add(next);
        else if (board[next] === stone && groupOf[next] === -1) {
          groupOf[next] = groups.length;
          stack.push(next);
        }
      }
    }
    if (group.edges[0] && group.edges[1]) return { reach, edges, connected: true };
    groups.push(group);
  }

  for (let cell = 0; cell < HEX_CELLS; cell++) {
    if (board[cell] !== null) continue;
    const cells = new Set<number>();
    edges[0][cell] = onEdge(cell, stone, 0);
    edges[1][cell] = onEdge(cell, stone, 1);
    for (const next of NEIGHBORS[cell]!) {
      if (board[next] === null) cells.add(next);
      else if (board[next] === stone) {
        const group = groups[groupOf[next]!]!;
        for (const far of group.around) cells.add(far);
        if (group.edges[0]) edges[0][cell] = true;
        if (group.edges[1]) edges[1][cell] = true;
      }
    }
    cells.delete(cell);
    reach[cell] = [...cells];
  }
  return { reach, edges, connected: false };
}

/**
 * 辺からの遠さ。相手はいつも一番良い道をふさいでくるので、
 * 「2番目に近い隣」から数える（道が2本あって初めて近いとみなす）。
 */
function distances({ reach, edges }: Links, side: 0 | 1, need: 1 | 2): Uint8Array {
  const distance = new Uint8Array(HEX_CELLS).fill(FAR);
  const seen = new Uint8Array(HEX_CELLS);
  const queue: number[] = [];
  edges[side].forEach((touching, cell) => {
    if (!touching) return;
    distance[cell] = 1;
    queue.push(cell);
  });
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head]!;
    for (const next of reach[cell]!) {
      if (distance[next] !== FAR) continue;
      seen[next]! += 1;
      if (seen[next]! < need) continue;
      distance[next] = distance[cell]! + 1;
      queue.push(next);
    }
  }
  return distance;
}

type Outlook = { connected: boolean; left: number; ways: number; totals: number[] };

/** つなぎ切るまでの遠さと、その道の多さ */
function outlook(board: Board, stone: Stone): Outlook {
  const links = linksFor(board, stone);
  if (links.connected) return { connected: true, left: 0, ways: 0, totals: [] };
  const summary = (need: 1 | 2) => {
    const a = distances(links, 0, need);
    const b = distances(links, 1, need);
    const totals = Array.from(a, (value, cell) => value + b[cell]!);
    const left = Math.min(...totals);
    return { left, ways: totals.filter((total) => total === left).length, totals };
  };
  const careful = summary(2);
  if (careful.left < FAR) return { connected: false, ...careful };
  // 2本道がどこにも残っていないとき。普通の近さで数え、その分遠いとみなす
  const plain = summary(1);
  return { connected: false, ...plain, left: Math.min(plain.left + 4, FAR) };
}

const other = (stone: Stone): Stone => (stone === 0 ? 1 : 0);

function evaluate(board: Board, me: Stone): number {
  const mine = outlook(board, me);
  if (mine.connected) return WIN_SCORE;
  const theirs = outlook(board, other(me));
  if (theirs.connected) return -WIN_SCORE;
  return (theirs.left - mine.left) * 100 + Math.min(mine.ways, 40) - Math.min(theirs.ways, 40);
}

function put(board: Board, cell: number, stone: Stone): Board {
  const next = board.slice();
  next[cell] = stone;
  return next;
}

function chooseCell(board: Board, me: Stone, depth: number, ms: number): number | null {
  const deadline = new Deadline(ms);
  // どちらかにとって大事な道の上にあるマスから調べる
  const mine = outlook(board, me);
  const theirs = outlook(board, other(me));
  const cells = board
    .flatMap((stone, cell) => (stone === null ? [cell] : []))
    .map((cell) => ({
      cell,
      key: (mine.totals[cell] ?? FAR) + (theirs.totals[cell] ?? FAR) + Math.random() * 0.5,
    }))
    .sort((a, b) => a.key - b.key)
    .map(({ cell }) => cell);

  const scored: { cell: number; score: number }[] = [];
  for (const cell of cells) {
    const score = evaluate(put(board, cell, me), me);
    if (score === WIN_SCORE) return cell;
    scored.push({ cell, score });
    if (deadline.passed()) break;
  }
  scored.sort((a, b) => b.score - a.score);
  if (depth < 2) return scored[0]?.cell ?? null;

  let best = scored[0]?.cell ?? null;
  let bestScore = -Infinity;
  for (const { cell } of scored.slice(0, HARD_WIDTH)) {
    const next = put(board, cell, me);
    let worst = Infinity;
    // 相手の一番きびしい返事は、道の上のマスにある
    for (const reply of cells) {
      if (reply === cell) continue;
      if (deadline.passed()) return best;
      worst = Math.min(worst, evaluate(put(next, reply, other(me)), me));
      if (worst <= bestScore) break;
    }
    if (worst > bestScore) {
      bestScore = worst;
      best = cell;
    }
  }
  return best;
}

export type HexCpuChoice = number | "swap" | "decline-swap";

/** 盤の中央から見た位置。along が 0 のマスは、両者の辺を結ぶ近道（短い対角線）の上にある */
function fromCenter(cell: number): { along: number; distance: number } {
  const middle = Math.floor(HEX_SIZE / 2);
  const { row, col } = hexCoord(cell);
  const dr = row - middle;
  const dc = col - middle;
  const along = Math.abs(dr + dc);
  return { along, distance: Math.max(Math.abs(dr), Math.abs(dc), along) };
}

/** 最初の石を自分のものにする価値があるか。CPU 同士で、取った場合と取らない場合を比べて決めた */
function worthSwapping(cell: number): boolean {
  const { along, distance } = fromCenter(cell);
  return distance <= 3 || along === 0;
}

/** 先手の1手目。後手に取られても大きな損にならない、中央から少し離れたマス */
const OPENINGS = Array.from({ length: HEX_CELLS }, (_, cell) => cell).filter((cell) => {
  const { along, distance } = fromCenter(cell);
  return distance === 4 && along === 4;
});

export function chooseHexMove(
  state: HexState,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): HexCpuChoice | null {
  if (state.current !== cpuPlayer) return null;
  if (state.swapPending) {
    return worthSwapping(state.firstMoveIndex!) ? "swap" : "decline-swap";
  }

  const { board } = state;
  if (board.every((cell) => cell === null)) return pickRandom(OPENINGS);

  const { depth, ms, blunder } = LEVELS[difficulty];
  const me = stoneForPlayer(state, cpuPlayer);
  if (blunder && Math.random() < blunder) {
    const empty = board.flatMap((cell, index) => (cell === null ? [index] : []));
    const win = empty.find((cell) => outlook(put(board, cell, me), me).connected);
    return win ?? pickRandom(empty);
  }
  return chooseCell(board, me, depth, ms);
}

export function applyHexCpuChoice(state: HexState, choice: HexCpuChoice): HexState | null {
  if (choice === "swap") return applyHexSwap(state);
  if (choice === "decline-swap") {
    return declineHexSwap(state);
  }
  const placed = placeHexStone(state, choice);
  return placed?.next ?? null;
}

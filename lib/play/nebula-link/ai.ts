import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { pickFromTopTier } from "@/lib/play/cpu/random";
import {
  NEBULA_CORE,
  NEBULA_MONO_ID,
  NEBULA_SIZE,
  legalNebulaPlacements,
  nebulaIndex,
  nebulaNeighbors4,
  nebulaNeighbors8,
  nebulaVictoryPlayer,
  pieceCellsAt,
  playerHomeEdge,
  type NebulaBoard,
  type NebulaEdge,
  type NebulaPlacement,
  type NebulaState,
} from "@/lib/play/nebula-link";

export type NebulaCpuMove =
  | { kind: "spin" }
  | { kind: "place"; placement: NebulaPlacement }
  | { kind: "pass" };

const WIN_SCORE = 1_000_000;
/** 囲めなくなった側の残りマス数として扱う値 */
const BLOCKED_COST = 60;
const MID = Math.floor(NEBULA_SIZE / 2);
/** 最善手からどれだけ点の低い手まで選ぶか（点はおおよそマス数） */
const SPREAD: Record<CpuDifficulty, number> = { easy: 4, normal: 1.2, hard: 0 };
const LAST = NEBULA_SIZE - 1;

/** ホーム辺を「上辺」とみなした座標から、盤の座標へ戻す */
function toBoard(edge: NebulaEdge, r: number, c: number): number {
  switch (edge) {
    case "north":
      return nebulaIndex(r, c);
    case "south":
      return nebulaIndex(LAST - r, LAST - c);
    case "east":
      return nebulaIndex(c, LAST - r);
    case "west":
      return nebulaIndex(LAST - c, r);
  }
}

/**
 * 星核をホーム辺側に閉じ込めるのに、あと何マス自分のマスが要るかの目安。
 *
 * 勝つには、星核からホーム辺へ抜ける道（自分のマスを通らない上下左右の道）を残したまま、
 * その道の左右のホーム辺を、星核の向こう側を回る8方向につながった壁で結ぶ必要がある。
 * まず星核からホーム辺への最短の道を1本決め、その道を越えない壁の最短経路を求める。
 * 自分のマスは 0、空きマスは 1、相手のマス・星核・道のマスは通れない。自分のマスと辺で接する
 * 空きマスは、この先も自分では埋められない（新しい形は自分のマスと辺で接してはいけない）ので
 * 通れない扱いにする。そのほかの置き方の制限は見ない概算。
 * 星核がもうホーム辺へ抜けられないときは Infinity（その囲いは勝ちにならず、外せない）。
 */
export function nebulaEnclosureCost(
  board: NebulaBoard,
  player: number,
  playerCount: number
): number {
  const edge = playerHomeEdge(player, playerCount);
  const size = NEBULA_SIZE;
  const own = (r: number, c: number) => board[toBoard(edge, r, c)] === player;

  // 星核からホーム辺（ホーム辺を上にした座標で 0 行目）への道。まっすぐ上を先に試す
  const parent = new Int32Array(size * size).fill(-1);
  const seen = new Uint8Array(size * size);
  const start = MID * size + MID;
  seen[start] = 1;
  const queue = [start];
  let exit = -1;
  for (let q = 0; q < queue.length && exit < 0; q++) {
    const key = queue[q];
    const r = Math.floor(key / size);
    const c = key % size;
    for (const [dr, dc] of STEPS4) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const nk = nr * size + nc;
      if (seen[nk] || own(nr, nc)) continue;
      seen[nk] = 1;
      parent[nk] = key;
      if (nr === 0) {
        exit = nk;
        break;
      }
      queue.push(nk);
    }
  }
  if (exit < 0) return Infinity;
  const corridor = new Uint8Array(size * size);
  for (let k = exit; k >= 0; k = parent[k]) corridor[k] = 1;
  const exitCol = exit % size;

  const blockedForOwn = new Uint8Array(size * size);
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== player) continue;
    for (const n of nebulaNeighbors4(i)) if (board[n] === null) blockedForOwn[n] = 1;
  }
  const weight = (r: number, c: number): number => {
    if (corridor[r * size + c]) return Infinity;
    const idx = toBoard(edge, r, c);
    if (idx === NEBULA_CORE) return Infinity;
    const owner = board[idx];
    if (owner === null) return blockedForOwn[idx] ? Infinity : 1;
    return owner === player ? 0 : Infinity;
  };

  // 0-1 BFS（重みは 0 か 1）。両端から出し入れできる配列で処理する。
  const dist = new Array<number>(size * size).fill(Infinity);
  const cap = (size * size * 8 + 32) * 2;
  const deque = new Int32Array(cap);
  let head = Math.floor(cap / 2);
  let tail = head;
  const pushFront = (k: number) => { head -= 1; deque[head] = k; };
  const pushBack = (k: number) => { deque[tail] = k; tail += 1; };
  for (let c = 0; c < exitCol; c++) {
    const w = weight(0, c);
    if (w === Infinity) continue;
    dist[c] = w;
    if (w === 0) pushFront(c);
    else pushBack(c);
  }
  const done = new Uint8Array(size * size);
  while (head < tail) {
    const key = deque[head];
    head += 1;
    if (done[key]) continue;
    done[key] = 1;
    const r = Math.floor(key / size);
    const c = key % size;
    if (r === 0 && c > exitCol) return dist[key];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const nk = nr * size + nc;
        if (done[nk]) continue;
        const w = weight(nr, nc);
        if (w === Infinity) continue;
        const nd = dist[key] + w;
        if (nd < dist[nk]) {
          dist[nk] = nd;
          if (w === 0) pushFront(nk);
          else pushBack(nk);
        }
      }
    }
  }
  return Infinity;
}

/** 上を先に試す上下左右（ホーム辺を上にした座標） */
const STEPS4: [number, number][] = [[-1, 0], [0, -1], [0, 1], [1, 0]];

/** 次に角でつなげられる空きマスの数（置き場所の余裕） */
function cornerFrontier(board: NebulaBoard, player: number): number {
  let count = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== null || i === NEBULA_CORE) continue;
    if (nebulaNeighbors4(i).some((n) => board[n] === player)) continue;
    if (nebulaNeighbors8(i).some((n) => board[n] === player)) count += 1;
  }
  return count;
}

function placeOnBoard(board: NebulaBoard, player: number, placement: NebulaPlacement): NebulaBoard {
  const next = board.slice();
  for (const { row, col } of pieceCellsAt(
    placement.pieceId,
    placement.rotation,
    placement.anchorRow,
    placement.anchorCol
  )) {
    next[nebulaIndex(row, col)] = player;
  }
  return next;
}

function capped(cost: number): number {
  return cost === Infinity ? BLOCKED_COST : Math.min(cost, BLOCKED_COST);
}

export function scoreNebulaPlacement(
  state: NebulaState,
  player: number,
  placement: NebulaPlacement,
  difficulty: CpuDifficulty
): number {
  const board = placeOnBoard(state.board, player, placement);
  const victor = nebulaVictoryPlayer(board, state.playerCount);
  if (victor === player) return WIN_SCORE;

  const mine = capped(nebulaEnclosureCost(board, player, state.playerCount));
  let opponentBest = BLOCKED_COST;
  let opponentBefore = BLOCKED_COST;
  for (let p = 0; p < state.playerCount; p++) {
    if (p === player) continue;
    opponentBest = Math.min(opponentBest, capped(nebulaEnclosureCost(board, p, state.playerCount)));
    opponentBefore = Math.min(
      opponentBefore,
      capped(nebulaEnclosureCost(state.board, p, state.playerCount))
    );
  }

  // 相手があと少しで囲めるときは、ふさぐ手を重く見る
  const danger = difficulty === "hard" ? (opponentBefore <= 5 ? 2.2 : 1.15) : opponentBefore <= 3 ? 1.6 : 1;
  const frontier = difficulty === "easy" ? 0 : Math.min(cornerFrontier(board, player), 30) * 0.04;
  const size = pieceCellsAt(placement.pieceId, placement.rotation, 0, 0).length;
  return danger * opponentBest - mine + frontier + size * 0.01;
}

/** CPU の1手。ルーレットを回す前なら必ず回し、置ける形がなければパスする。 */
export function chooseNebulaMove(
  state: NebulaState,
  difficulty: CpuDifficulty,
  seat: number
): NebulaCpuMove | null {
  if (state.gameOver || state.currentPlayer !== seat) return null;
  if (state.roulette.length === 0) return { kind: "spin" };
  const pieces = [...state.roulette, NEBULA_MONO_ID];
  const legal = legalNebulaPlacements(state.board, seat, state.playerCount, pieces);
  if (legal.length === 0) return { kind: "pass" };
  const scored = legal.map((placement) => ({
    placement,
    score: scoreNebulaPlacement(state, seat, placement, difficulty),
  }));
  const wins = scored.filter((s) => s.score >= WIN_SCORE);
  if (wins.length > 0) return { kind: "place", placement: wins[0]!.placement };
  // 点数は「残りマス数の差」なので、ぶれ幅もマス数で決める
  const pick = pickFromTopTier(scored, SPREAD[difficulty]);
  return pick ? { kind: "place", placement: pick.placement } : { kind: "pass" };
}

export type Player = 0 | 1;
type Piece = { player: Player; king?: true };
type Board = (Piece | null)[];
export type Move = { from: number; to: number };
type Result = { winner: Player | null; reason: "escape" | "king-captured" | "blocked" | "limit" };

export type BrandubhState = {
  board: Board;
  current: Player;
  ply: number;
  result: Result | null;
};

export const SIZE = 7;
export const THRONE = 24;
export const LIMIT = 200;
const ESCAPES = [0, 6, 42, 48];
const DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

export function isEscape(index: number): boolean {
  return ESCAPES.includes(index);
}

export function initialBrandubh(): BrandubhState {
  const board: Board = Array(SIZE * SIZE).fill(null);
  for (const index of [3, 10, 21, 22, 26, 27, 38, 45]) board[index] = { player: 0 };
  for (const index of [17, 23, 25, 31]) board[index] = { player: 1 };
  board[THRONE] = { player: 1, king: true };
  return { board, current: 0, ply: 0, result: null };
}

function offset(index: number, dr: number, dc: number): number {
  const row = Math.floor(index / SIZE) + dr;
  const col = index % SIZE + dc;
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE ? row * SIZE + col : -1;
}

export function brandubhMoves(state: BrandubhState, from?: number): Move[] {
  if (state.result) return [];
  const sources = from === undefined ? state.board.keys() : [from];
  const moves: Move[] = [];
  for (const source of sources) {
    const piece = state.board[source];
    if (piece?.player !== state.current) continue;
    for (const [dr, dc] of DIRECTIONS) {
      let to = offset(source, dr, dc);
      while (to !== -1 && state.board[to] === null) {
        if (!piece.king && (to === THRONE || isEscape(to))) break;
        moves.push({ from: source, to });
        to = offset(to, dr, dc);
      }
    }
  }
  return moves;
}

function kingIsCaptured(board: Board, king: number, to: number): boolean {
  const neighbors = DIRECTIONS.map(([dr, dc]) => offset(king, dr, dc));
  if (!neighbors.includes(to)) return false;
  if (king === THRONE || neighbors.includes(THRONE)) {
    return neighbors.every((index) => index === THRONE || board[index]?.player === 0);
  }
  const [up, down, left, right] = neighbors;
  return (board[up]?.player === 0 && board[down]?.player === 0) ||
    (board[left]?.player === 0 && board[right]?.player === 0);
}

export function applyBrandubhMove(state: BrandubhState, { from, to }: Move): BrandubhState {
  if (!brandubhMoves(state, from).some((move) => move.to === to)) return state;
  const player = state.current;
  const opponent = player === 0 ? 1 : 0;
  const board = [...state.board];
  board[to] = board[from];
  board[from] = null;

  const captures: number[] = [];
  for (const [dr, dc] of DIRECTIONS) {
    const adjacent = offset(to, dr, dc);
    const enemy = board[adjacent];
    if (enemy?.player !== opponent) continue;
    if (enemy.king) {
      if (kingIsCaptured(board, adjacent, to)) captures.push(adjacent);
    } else {
      const support = offset(adjacent, dr, dc);
      if (board[support]?.player === player || isEscape(support) ||
          (support === THRONE && board[support] === null)) captures.push(adjacent);
    }
  }
  const kingCaptured = captures.some((index) => board[index]?.king);
  for (const index of captures) board[index] = null;

  const next: BrandubhState = { board, current: opponent, ply: state.ply + 1, result: null };
  if (board[to]?.king && isEscape(to)) next.result = { winner: player, reason: "escape" };
  else if (kingCaptured) next.result = { winner: player, reason: "king-captured" };
  else if (brandubhMoves(next).length === 0) next.result = { winner: player, reason: "blocked" };
  else if (next.ply >= LIMIT) next.result = { winner: null, reason: "limit" };
  return next;
}

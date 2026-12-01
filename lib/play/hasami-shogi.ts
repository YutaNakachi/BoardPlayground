export type Player = 0 | 1;
export type Move = { from: number; to: number };
type Board = (Player | null)[];
type Result = { winner: Player | null; reason: "capture-lead" | "blocked" | "limit" };

export type HasamiShogiState = {
  board: Board;
  current: Player;
  captured: [number, number];
  ply: number;
  result: Result | null;
};

export const SIZE = 9;
export const LIMIT = 300;
const DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const CORNERS = [[0, 1, 9], [8, 7, 17], [72, 63, 73], [80, 71, 79]] as const;

export function initialHasamiShogi(): HasamiShogiState {
  return {
    board: Array.from({ length: SIZE * SIZE }, (_, index) =>
      index < SIZE ? 1 : index >= SIZE * (SIZE - 1) ? 0 : null
    ),
    current: 0,
    captured: [0, 0],
    ply: 0,
    result: null,
  };
}

function inside(row: number, col: number): boolean {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

function destinations(board: Board, from: number): number[] {
  const targets: number[] = [];
  for (const [dr, dc] of DIRECTIONS) {
    let row = Math.floor(from / SIZE) + dr;
    let col = from % SIZE + dc;
    while (inside(row, col) && board[row * SIZE + col] === null) {
      targets.push(row * SIZE + col);
      row += dr;
      col += dc;
    }
  }
  return targets;
}

export function hasamiShogiMoves(state: HasamiShogiState, from?: number): Move[] {
  if (state.result) return [];
  const sources = from === undefined ? state.board.keys() : [from];
  const moves: Move[] = [];
  for (const source of sources) {
    if (state.board[source] !== state.current) continue;
    for (const to of destinations(state.board, source)) moves.push({ from: source, to });
  }
  return moves;
}

export function applyHasamiShogiMove(state: HasamiShogiState, { from, to }: Move): HasamiShogiState {
  if (!hasamiShogiMoves(state, from).some((move) => move.to === to)) return state;

  const player = state.current;
  const opponent = player === 0 ? 1 : 0;
  const board = [...state.board];
  board[from] = null;
  board[to] = player;

  const captures = new Set<number>();
  for (const [dr, dc] of DIRECTIONS) {
    const line: number[] = [];
    let row = Math.floor(to / SIZE) + dr;
    let col = to % SIZE + dc;
    while (inside(row, col) && board[row * SIZE + col] === opponent) {
      line.push(row * SIZE + col);
      row += dr;
      col += dc;
    }
    if (inside(row, col) && board[row * SIZE + col] === player) {
      for (const index of line) captures.add(index);
    }
  }
  for (const [corner, a, b] of CORNERS) {
    if ((to === a || to === b) && board[corner] === opponent &&
        board[a] === player && board[b] === player) captures.add(corner);
  }
  for (const index of captures) board[index] = null;

  const captured: [number, number] = [...state.captured];
  captured[player] += captures.size;
  const next: HasamiShogiState = {
    board, captured, current: opponent, ply: state.ply + 1, result: null,
  };
  const lead = captured[player] - captured[opponent];
  if (lead >= 5) next.result = { winner: player, reason: "capture-lead" };
  else if (hasamiShogiMoves(next).length === 0) {
    next.result = { winner: player, reason: "blocked" };
  } else if (next.ply >= LIMIT) {
    next.result = { winner: lead === 0 ? null : lead > 0 ? player : opponent, reason: "limit" };
  }
  return next;
}

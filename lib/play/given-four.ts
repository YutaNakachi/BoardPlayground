export const SIZE = 4;
export const CELL_COUNT = SIZE * SIZE;
export const PIECE_COUNT = 16;

export type Player = 0 | 1;
export type PieceId = number;

export type TraitKey = "shade" | "height" | "shape" | "top";

export type PieceTraits = Record<TraitKey, 0 | 1>;

export const TRAIT_KEYS: readonly TraitKey[] = [
  "shade",
  "height",
  "shape",
  "top",
] as const;

export type WinLine = {
  cells: readonly [number, number, number, number];
  shared: TraitKey[];
};

export type GivenFourPhase = "give" | "place";

export type GivenFourResult =
  | { kind: "win"; winner: Player; line: WinLine }
  | { kind: "draw" };

export type GivenFourState = {
  board: (PieceId | null)[];
  /** まだ渡されていない駒（並べ順は ID 昇順） */
  pool: PieceId[];
  holding: PieceId | null;
  phase: GivenFourPhase;
  current: Player;
  squareWins: boolean;
  result: GivenFourResult | null;
  /** 置いた回数（0〜16） */
  ply: number;
};

export type GivenFourMove =
  | { type: "give"; piece: PieceId }
  | { type: "place"; index: number };

export type GivenFourOptions = {
  squareWins?: boolean;
  /** 最初に駒を渡す側（既定 0＝プレイヤー1） */
  firstPlayer?: Player;
};

export function pieceTraits(id: PieceId): PieceTraits {
  return {
    shade: (id & 1) as 0 | 1,
    height: ((id >> 1) & 1) as 0 | 1,
    shape: ((id >> 2) & 1) as 0 | 1,
    top: ((id >> 3) & 1) as 0 | 1,
  };
}

export function allPieceIds(): PieceId[] {
  return Array.from({ length: PIECE_COUNT }, (_, i) => i);
}

export function gfIndex(row: number, col: number): number {
  return row * SIZE + col;
}

export function sharedTraits(pieces: readonly PieceId[]): TraitKey[] {
  if (pieces.length === 0) return [];
  const first = pieceTraits(pieces[0]!);
  return TRAIT_KEYS.filter((key) =>
    pieces.every((id) => pieceTraits(id)[key] === first[key])
  );
}

function lineCells(): Array<readonly [number, number, number, number]> {
  const lines: Array<readonly [number, number, number, number]> = [];
  for (let row = 0; row < SIZE; row++) {
    lines.push([
      gfIndex(row, 0),
      gfIndex(row, 1),
      gfIndex(row, 2),
      gfIndex(row, 3),
    ]);
  }
  for (let col = 0; col < SIZE; col++) {
    lines.push([
      gfIndex(0, col),
      gfIndex(1, col),
      gfIndex(2, col),
      gfIndex(3, col),
    ]);
  }
  lines.push([0, 5, 10, 15], [3, 6, 9, 12]);
  return lines;
}

function squareCells(): Array<readonly [number, number, number, number]> {
  const squares: Array<readonly [number, number, number, number]> = [];
  for (let row = 0; row < SIZE - 1; row++) {
    for (let col = 0; col < SIZE - 1; col++) {
      squares.push([
        gfIndex(row, col),
        gfIndex(row, col + 1),
        gfIndex(row + 1, col),
        gfIndex(row + 1, col + 1),
      ]);
    }
  }
  return squares;
}

export function winningPatterns(squareWins: boolean): Array<
  readonly [number, number, number, number]
> {
  return squareWins ? [...lineCells(), ...squareCells()] : lineCells();
}

export function findWinningLine(
  board: readonly (PieceId | null)[],
  squareWins: boolean
): WinLine | null {
  for (const cells of winningPatterns(squareWins)) {
    const pieces = cells.map((i) => board[i]!);
    if (pieces.some((p) => p === null || p === undefined)) continue;
    const filled = pieces as PieceId[];
    const shared = sharedTraits(filled);
    if (shared.length > 0) {
      return { cells, shared };
    }
  }
  return null;
}

/** 指定マスにその駒を置いたとき勝ちになるか */
export function placementWins(
  board: readonly (PieceId | null)[],
  index: number,
  piece: PieceId,
  squareWins: boolean
): boolean {
  if (board[index] !== null) return false;
  const next = board.slice();
  next[index] = piece;
  return findWinningLine(next, squareWins) !== null;
}

export function emptyCells(board: readonly (PieceId | null)[]): number[] {
  const cells: number[] = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === null) cells.push(i);
  }
  return cells;
}

export function initialGivenFour(
  options: GivenFourOptions = {}
): GivenFourState {
  return {
    board: Array(CELL_COUNT).fill(null),
    pool: allPieceIds(),
    holding: null,
    phase: "give",
    current: options.firstPlayer ?? 0,
    squareWins: options.squareWins ?? false,
    result: null,
    ply: 0,
  };
}

export function givenFourMoves(state: GivenFourState): GivenFourMove[] {
  if (state.result) return [];
  if (state.phase === "give") {
    return state.pool.map((piece) => ({ type: "give" as const, piece }));
  }
  if (state.holding === null) return [];
  return emptyCells(state.board).map((index) => ({
    type: "place" as const,
    index,
  }));
}

export function applyGivenFourMove(
  state: GivenFourState,
  move: GivenFourMove
): GivenFourState {
  if (state.result) return state;

  if (move.type === "give") {
    if (state.phase !== "give") return state;
    if (!state.pool.includes(move.piece)) return state;
    const pool = state.pool.filter((id) => id !== move.piece);
    return {
      ...state,
      pool,
      holding: move.piece,
      phase: "place",
      current: state.current === 0 ? 1 : 0,
    };
  }

  if (state.phase !== "place" || state.holding === null) return state;
  if (move.index < 0 || move.index >= CELL_COUNT) return state;
  if (state.board[move.index] !== null) return state;

  const board = state.board.slice();
  board[move.index] = state.holding;
  const ply = state.ply + 1;
  const line = findWinningLine(board, state.squareWins);
  if (line) {
    return {
      ...state,
      board,
      holding: null,
      ply,
      result: { kind: "win", winner: state.current, line },
    };
  }
  if (ply >= CELL_COUNT) {
    return {
      ...state,
      board,
      holding: null,
      ply,
      result: { kind: "draw" },
    };
  }
  return {
    ...state,
    board,
    holding: null,
    phase: "give",
    ply,
    // 置いた側が次に渡す
  };
}

/** 相手に渡すと即負けになりうる駒か（相手の置きで勝ち） */
export function pieceGivesImmediateWin(
  board: readonly (PieceId | null)[],
  piece: PieceId,
  squareWins: boolean
): boolean {
  for (const index of emptyCells(board)) {
    if (placementWins(board, index, piece, squareWins)) return true;
  }
  return false;
}

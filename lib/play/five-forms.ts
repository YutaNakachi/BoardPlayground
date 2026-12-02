/** 五路の型札 — 純粋なルールロジック（UI 非依存） */

export type Player = 0 | 1;
export type PieceKind = "master" | "student";
export type Cell = { player: Player; kind: PieceKind } | null;

export type Offset = { dx: number; dy: number };

export type FormCardId =
  | "thrust"
  | "storm"
  | "leap"
  | "bound"
  | "cross"
  | "rock"
  | "spin"
  | "flash"
  | "dance"
  | "sickle"
  | "dash"
  | "advance"
  | "wing"
  | "impact"
  | "coil"
  | "fang";

export type FormCardDef = {
  id: FormCardId;
  /** 公開表示用の漢字一字（市販品の動物名などは使わない） */
  name: string;
  /** 手番プレイヤー視点。dy 負＝前方（相手陣側） */
  moves: readonly Offset[];
};

export type PlayMove = {
  type: "play";
  cardIndex: 0 | 1;
  from: number;
  to: number;
};

export type PassMove = {
  type: "pass";
  cardIndex: 0 | 1;
};

export type Move = PlayMove | PassMove;

export type ResultReason = "capture" | "temple" | "limit";

export type FiveFormsResult = {
  winner: Player | null;
  reason: ResultReason;
};

export type FiveFormsState = {
  board: Cell[];
  hands: [FormCardId[], FormCardId[]];
  shared: FormCardId;
  current: Player;
  /** 今局の開始席。常に下側の先手=0（配札後に開始側を先手へ割り当てる） */
  starter: Player;
  ply: number;
  result: FiveFormsResult | null;
};

export const SIZE = 5;
export const LIMIT = 200;

/** 先手（下側）の師範初期位置＝後手の門 */
export const SENTE_TEMPLE = 4 * SIZE + 2;
/** 後手（上側）の師範初期位置＝先手の門 */
export const GOTE_TEMPLE = 0 * SIZE + 2;

export const FORM_CARDS: readonly FormCardDef[] = [
  { id: "thrust", name: "突", moves: [{ dx: 0, dy: -2 }, { dx: 0, dy: 1 }] },
  {
    id: "storm",
    name: "嵐",
    moves: [
      { dx: -2, dy: 0 },
      { dx: 2, dy: 0 },
      { dx: -1, dy: -1 },
      { dx: 1, dy: -1 },
    ],
  },
  {
    id: "leap",
    name: "跳",
    moves: [
      { dx: -2, dy: 0 },
      { dx: -1, dy: -1 },
      { dx: 1, dy: 1 },
    ],
  },
  {
    id: "bound",
    name: "躍",
    moves: [
      { dx: 2, dy: 0 },
      { dx: 1, dy: -1 },
      { dx: -1, dy: 1 },
    ],
  },
  {
    id: "cross",
    name: "横",
    moves: [
      { dx: -2, dy: 0 },
      { dx: 2, dy: 0 },
      { dx: 0, dy: -1 },
    ],
  },
  {
    id: "rock",
    name: "磐",
    moves: [
      { dx: -1, dy: -1 },
      { dx: 1, dy: -1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ],
  },
  {
    id: "spin",
    name: "旋",
    moves: [
      { dx: -1, dy: -1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
      { dx: 1, dy: 1 },
    ],
  },
  {
    id: "flash",
    name: "閃",
    moves: [
      { dx: 1, dy: -1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
      { dx: -1, dy: 1 },
    ],
  },
  {
    id: "dance",
    name: "踊",
    moves: [
      { dx: -1, dy: -1 },
      { dx: 1, dy: -1 },
      { dx: -1, dy: 1 },
      { dx: 1, dy: 1 },
    ],
  },
  {
    id: "sickle",
    name: "鎌",
    moves: [
      { dx: -1, dy: -1 },
      { dx: 1, dy: -1 },
      { dx: 0, dy: 1 },
    ],
  },
  {
    id: "dash",
    name: "奔",
    moves: [
      { dx: 0, dy: -1 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
    ],
  },
  {
    id: "advance",
    name: "挺",
    moves: [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
    ],
  },
  {
    id: "wing",
    name: "翼",
    moves: [
      { dx: 0, dy: -1 },
      { dx: -1, dy: 1 },
      { dx: 1, dy: 1 },
    ],
  },
  {
    id: "impact",
    name: "衝",
    moves: [
      { dx: -1, dy: 0 },
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
    ],
  },
  {
    id: "coil",
    name: "蜿",
    moves: [
      { dx: -1, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 1, dy: 1 },
    ],
  },
  {
    id: "fang",
    name: "牙",
    moves: [
      { dx: 1, dy: -1 },
      { dx: -1, dy: 0 },
      { dx: -1, dy: 1 },
    ],
  },
] as const;

const CARD_BY_ID: Record<FormCardId, FormCardDef> = Object.fromEntries(
  FORM_CARDS.map((card) => [card.id, card])
) as Record<FormCardId, FormCardDef>;

export function getFormCard(id: FormCardId): FormCardDef {
  return CARD_BY_ID[id];
}

export function opponentOf(player: Player): Player {
  return player === 0 ? 1 : 0;
}

export function templeOf(player: Player): number {
  return player === 0 ? SENTE_TEMPLE : GOTE_TEMPLE;
}

/** 相手陣の門（師範の勝ち入りマス） */
export function targetTempleOf(player: Player): number {
  return templeOf(opponentOf(player));
}

function inside(row: number, col: number): boolean {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

export function indexOf(row: number, col: number): number {
  return row * SIZE + col;
}

export function rowOf(index: number): number {
  return Math.floor(index / SIZE);
}

export function colOf(index: number): number {
  return index % SIZE;
}

/** プレイヤー視点の相対オフセットを盤座標の差分へ */
export function boardDelta(player: Player, offset: Offset): Offset {
  if (player === 0) return offset;
  return { dx: -offset.dx, dy: -offset.dy };
}

function emptyBoard(): Cell[] {
  return Array.from({ length: SIZE * SIZE }, () => null);
}

function placeHomeRow(board: Cell[], player: Player): void {
  const row = player === 0 ? SIZE - 1 : 0;
  for (let col = 0; col < SIZE; col++) {
    board[indexOf(row, col)] = {
      player,
      kind: col === 2 ? "master" : "student",
    };
  }
}

function shuffleInPlace<T>(items: T[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
}

export type DealResult = {
  hands: [FormCardId[], FormCardId[]];
  shared: FormCardId;
  starter: Player;
};

/**
 * 16枚から5枚を配る（テスト用に rng 差し替え可）。
 * 開始側の手札を下側の先手(0)へ割り当て、後手(1)は上側。初手は常に先手。
 */
export function dealFiveForms(rng: () => number = Math.random): DealResult {
  const pool = FORM_CARDS.map((card) => card.id);
  shuffleInPlace(pool, rng);
  const picked = pool.slice(0, 5) as FormCardId[];
  const handA: FormCardId[] = [picked[0]!, picked[1]!];
  const handB: FormCardId[] = [picked[2]!, picked[3]!];
  const shared = picked[4]!;
  // どちらの手番ペアが開始側かを決め、開始側を先手席(0)へ固定する
  const aStarts = rng() < 0.5;
  return {
    hands: aStarts ? [handA, handB] : [handB, handA],
    shared,
    starter: 0,
  };
}

export function initialFiveForms(
  deal: DealResult = dealFiveForms()
): FiveFormsState {
  const board = emptyBoard();
  placeHomeRow(board, 0);
  placeHomeRow(board, 1);
  // 開始側は常に下側の先手。deal.starter は互換のため残すが 0 固定
  const starter: Player = 0;
  return {
    board,
    hands: [
      [...deal.hands[0]],
      [...deal.hands[1]],
    ],
    shared: deal.shared,
    current: starter,
    starter,
    ply: 0,
    result: null,
  };
}

export function cardMovesForPlayer(cardId: FormCardId, player: Player): Offset[] {
  return getFormCard(cardId).moves.map((offset) => boardDelta(player, offset));
}

/** 盤の表示向きに合わせた型札の移動方向。 */
export function displayedFormOffsets(
  cardId: FormCardId,
  player: Player,
  boardFlipped: boolean
): Offset[] {
  return cardMovesForPlayer(cardId, player).map((offset) =>
    boardDelta(boardFlipped ? 1 : 0, offset)
  );
}

function destinationIndex(from: number, delta: Offset): number | null {
  const row = rowOf(from) + delta.dy;
  const col = colOf(from) + delta.dx;
  if (!inside(row, col)) return null;
  return indexOf(row, col);
}

/** 指定札・指定駒からの合法移動先 */
export function destinationsFor(
  state: FiveFormsState,
  cardIndex: 0 | 1,
  from: number
): number[] {
  if (state.result) return [];
  const player = state.current;
  const piece = state.board[from];
  if (!piece || piece.player !== player) return [];
  const cardId = state.hands[player][cardIndex];
  if (!cardId) return [];

  const targets: number[] = [];
  for (const delta of cardMovesForPlayer(cardId, player)) {
    const to = destinationIndex(from, delta);
    if (to === null) continue;
    const occupant = state.board[to];
    if (occupant?.player === player) continue;
    targets.push(to);
  }
  return targets;
}

export function playMovesForCard(state: FiveFormsState, cardIndex: 0 | 1): PlayMove[] {
  if (state.result) return [];
  const player = state.current;
  const moves: PlayMove[] = [];
  for (let from = 0; from < state.board.length; from++) {
    if (state.board[from]?.player !== player) continue;
    for (const to of destinationsFor(state, cardIndex, from)) {
      moves.push({ type: "play", cardIndex, from, to });
    }
  }
  return moves;
}

export function hasAnyPlayMove(state: FiveFormsState): boolean {
  return playMovesForCard(state, 0).length > 0 || playMovesForCard(state, 1).length > 0;
}

/** 手番中の全合法手（動けるなら play のみ、動けなければ pass のみ） */
export function fiveFormsMoves(state: FiveFormsState): Move[] {
  if (state.result) return [];
  const plays = [...playMovesForCard(state, 0), ...playMovesForCard(state, 1)];
  if (plays.length > 0) return plays;
  return [
    { type: "pass", cardIndex: 0 },
    { type: "pass", cardIndex: 1 },
  ];
}

function swapCard(state: FiveFormsState, cardIndex: 0 | 1): {
  hands: [FormCardId[], FormCardId[]];
  shared: FormCardId;
} {
  const player = state.current;
  const hand = [...state.hands[player]] as FormCardId[];
  const used = hand[cardIndex]!;
  const nextShared = used;
  hand[cardIndex] = state.shared;
  const hands: [FormCardId[], FormCardId[]] = [
    player === 0 ? hand : [...state.hands[0]],
    player === 1 ? hand : [...state.hands[1]],
  ];
  return { hands, shared: nextShared };
}

function findMaster(board: readonly Cell[], player: Player): number {
  return board.findIndex((cell) => cell?.player === player && cell.kind === "master");
}

export function applyFiveFormsMove(state: FiveFormsState, move: Move): FiveFormsState {
  const legal = fiveFormsMoves(state);
  const ok = legal.some((candidate) => {
    if (candidate.type !== move.type) return false;
    if (candidate.cardIndex !== move.cardIndex) return false;
    if (candidate.type === "play" && move.type === "play") {
      return candidate.from === move.from && candidate.to === move.to;
    }
    return candidate.type === "pass" && move.type === "pass";
  });
  if (!ok) return state;

  const player = state.current;
  const opponent = opponentOf(player);
  const { hands, shared } = swapCard(state, move.cardIndex);
  let board = state.board;
  let result: FiveFormsResult | null = null;

  if (move.type === "play") {
    board = [...state.board];
    const piece = board[move.from];
    if (!piece) return state;
    const target = board[move.to];
    board[move.from] = null;
    board[move.to] = piece;

    if (target?.kind === "master") {
      result = { winner: player, reason: "capture" };
    } else if (piece.kind === "master" && move.to === targetTempleOf(player)) {
      result = { winner: player, reason: "temple" };
    }
  }

  const next: FiveFormsState = {
    board,
    hands,
    shared,
    current: opponent,
    starter: state.starter,
    ply: state.ply + 1,
    result,
  };

  if (!next.result && next.ply >= LIMIT) {
    next.result = { winner: null, reason: "limit" };
  }

  // 師範が盤上に残っているかの保険（不正状態防止）
  if (!next.result) {
    if (findMaster(next.board, 0) < 0) next.result = { winner: 1, reason: "capture" };
    else if (findMaster(next.board, 1) < 0) next.result = { winner: 0, reason: "capture" };
  }

  return next;
}

/** 選択中の札で動かせる駒のマス */
export function movablePieces(state: FiveFormsState, cardIndex: 0 | 1): number[] {
  const set = new Set<number>();
  for (const move of playMovesForCard(state, cardIndex)) set.add(move.from);
  return [...set];
}

/** 選択中の札で到達できる全マス（駒選択前のハイライト用） */
export function allDestinationsForCard(state: FiveFormsState, cardIndex: 0 | 1): number[] {
  const set = new Set<number>();
  for (const move of playMovesForCard(state, cardIndex)) set.add(move.to);
  return [...set];
}

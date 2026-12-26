import { chooseBySearch, type CpuLevels, type SearchGame } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  applyMiniShogiMove,
  isMiniKingInCheck,
  miniShogiMoves,
  repetitionCount,
  type Droppable,
  type MiniPieceType,
  type MiniShogiMove,
  type MiniShogiState,
  type Player,
} from "@/lib/play/mini-shogi";

const LEVELS: CpuLevels = {
  easy: { depth: 1, ms: 200, blunder: 0.3 },
  normal: { depth: 2, ms: 400 },
  hard: { depth: 20, ms: 700 },
};

const VALUE: Record<MiniPieceType, number> = { K: 0, R: 1000, B: 850, G: 600, S: 500, P: 100 };
const PROMOTED: Partial<Record<MiniPieceType, number>> = { R: 1400, B: 1200, S: 600, P: 550 };
/** 持ち駒は好きな所に打てるので、盤上より少し高い */
const HAND_BONUS = 1.1;

function sideScore(state: MiniShogiState, player: Player): number {
  let score = 0;
  for (const piece of state.board) {
    if (piece?.player !== player) continue;
    score += (piece.promoted ? PROMOTED[piece.type] : undefined) ?? VALUE[piece.type];
  }
  for (const [type, count] of Object.entries(state.hands[player]) as [Droppable, number][]) {
    score += VALUE[type] * HAND_BONUS * count;
  }
  return isMiniKingInCheck(state.board, player) ? score - 60 : score;
}

/** 取る手、成る手から先に読む */
function urgency(state: MiniShogiState, move: MiniShogiMove): number {
  if (move.kind === "drop") return 0;
  const taken = state.board[move.to];
  const mover = state.board[move.from];
  const gain = taken ? VALUE[taken.type] * 10 - VALUE[mover!.type] + 5000 : 0;
  return gain + (move.promote ? 3000 : 0);
}

type Position = { state: MiniShogiState; tookPiece: boolean };

const GAME: SearchGame<Position, MiniShogiMove> = {
  player: ({ state }) => state.current,
  moves: ({ state }) =>
    miniShogiMoves(state)
      .map((move) => ({ move, first: urgency(state, move) }))
      .sort((a, b) => b.first - a.first)
      .map(({ move }) => move),
  apply: ({ state }, move) => ({
    state: applyMiniShogiMove(state, move),
    tookPiece: move.kind === "move" && state.board[move.to] !== null,
  }),
  winner: ({ state }, moves) => {
    // 同じ局面が4回出たら先手の負け
    if (repetitionCount(state) >= 4) return 1;
    return moves.length > 0 ? null : state.current === 0 ? 1 : 0;
  },
  evaluate: ({ state }, me) => {
    const score = sideScore(state, 0) - sideScore(state, 1);
    return me === 0 ? score : -score;
  },
  // 駒を取った直後で読みをやめると、取り返されるのを見落とす
  unsettled: ({ tookPiece }) => tookPiece,
};

export function chooseMiniShogiMove(
  state: MiniShogiState,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): MiniShogiMove | null {
  if (state.current !== cpuPlayer) return null;
  return chooseBySearch(GAME, { state, tookPiece: false }, LEVELS[difficulty]);
}

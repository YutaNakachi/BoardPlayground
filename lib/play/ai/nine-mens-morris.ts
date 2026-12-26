import { chooseBySearch, type CpuLevels, type SearchGame } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  clickMorris,
  MORRIS_ADJ,
  MORRIS_MILLS,
  morrisCount,
  morrisFormsMill,
  morrisLegalDestinations,
  morrisRemovable,
  type MorrisState,
  type Player,
} from "@/lib/play/nine-mens-morris";

/** 順に押す点。駒を動かすときは「動かす駒」「行き先」の2つ */
export type MorrisCpuAction = { points: number[] };

const LEVELS: CpuLevels = {
  easy: { depth: 1, ms: 200, blunder: 0.3 },
  normal: { depth: 3, ms: 300 },
  hard: { depth: 20, ms: 600 },
};

export function applyMorrisCpuAction(state: MorrisState, action: MorrisCpuAction): MorrisState {
  return action.points.reduce(clickMorris, state);
}

function actionsOf(state: MorrisState): MorrisCpuAction[] {
  if (state.over) return [];
  if (state.removing) {
    const opponent: Player = state.current === 0 ? 1 : 0;
    return morrisRemovable(state.board, opponent).map((point) => ({ points: [point] }));
  }
  if (state.toPlace[state.current] > 0) {
    return state.board
      .flatMap((cell, point) => (cell === null ? [{ points: [point] }] : []))
      .sort((a, b) => placeValue(state, b.points[0]!) - placeValue(state, a.points[0]!));
  }
  return state.board.flatMap((cell, from) =>
    cell === state.current
      ? morrisLegalDestinations(state, from).map((to) => ({ points: [from, to] }))
      : []
  );
}

/** 3つ並ぶ点、相手を止める点、道の多い点の順に読む */
function placeValue({ board, current }: MorrisState, point: number): number {
  const after = (player: Player) => {
    const next = board.slice();
    next[point] = player;
    return morrisFormsMill(next, point, player);
  };
  const opponent: Player = current === 0 ? 1 : 0;
  return (after(current) ? 100 : 0) + (after(opponent) ? 50 : 0) + MORRIS_ADJ[point]!.length;
}

function sideScore({ board, toPlace }: MorrisState, player: Player): number {
  let score = (morrisCount(board, player) + toPlace[player]) * 100;
  for (const mill of MORRIS_MILLS) {
    const mine = mill.filter((point) => board[point] === player).length;
    const empty = mill.filter((point) => board[point] === null).length;
    if (mine === 3) score += 15;
    else if (mine === 2 && empty === 1) score += 12;
  }
  board.forEach((cell, point) => {
    if (cell !== player) return;
    score += 3 * MORRIS_ADJ[point]!.filter((next) => board[next] === null).length;
  });
  return score;
}

const GAME: SearchGame<MorrisState, MorrisCpuAction> = {
  player: (state) => state.current,
  moves: actionsOf,
  apply: applyMorrisCpuAction,
  winner: (state) => (state.over ? (state.winners[0] as Player) : null),
  evaluate: (state, me) => {
    const score = sideScore(state, 0) - sideScore(state, 1);
    return me === 0 ? score : -score;
  },
  // 駒を外すところまで読んでから比べる
  unsettled: (state) => state.removing,
};

export function chooseMorrisMove(
  state: MorrisState,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): MorrisCpuAction | null {
  if (state.over || state.current !== cpuPlayer) return null;
  return chooseBySearch(GAME, { ...state, selected: null }, LEVELS[difficulty]);
}

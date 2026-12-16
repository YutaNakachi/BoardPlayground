/**
 * 宣言すごろく。伏せたカードで「◯マス進む」と宣言し、相手は信じるか疑うかを選ぶ。
 * 仕様: docs/declare-race.md
 */

export type RacePlayer = 0 | 1;

/** ゴールのマス（ちょうどでなくてよい） */
export const RACE_GOAL = 30;
/** 後手が最初にいるマス（先手の有利をならす） */
export const SECOND_START = 2;
/** うそがばれたとき・疑って外れたときに戻るマス */
export const RACE_PENALTY = 2;
export const CARD_VALUES = [1, 2, 3, 4, 5, 6] as const;
export const MAX_DECLARE = 6;

export type Judgement = "believe" | "doubt";
/** 信じた / 疑ったら正直だった / 疑ったらうそだった */
export type RaceOutcome = "believed" | "honest" | "lie";

export type RacePlay = {
  /** 0 始まりの手番の通し番号 */
  turn: number;
  player: RacePlayer;
  /** 宣言者の手札のひと巡り目（0 始まり）。6枚使い切るごとに増える */
  cycle: number;
  card: number;
  declared: number;
  judgement: Judgement;
  outcome: RaceOutcome;
};

export type RaceStep = "declare" | "judge" | "reveal" | "over";

export type RaceState = {
  turn: number;
  first: RacePlayer;
  step: RaceStep;
  positions: [number, number];
  /** 残りの手札（小さい順） */
  hands: [number[], number[]];
  /** 何巡目の手札を使っているか */
  cycles: [number, number];
  /** 伏せたカードと宣言（判定待ち） */
  pending: { card: number; declared: number } | null;
  last: RacePlay | null;
  history: RacePlay[];
  winner: RacePlayer | null;
};

export function other(player: RacePlayer): RacePlayer {
  return player === 0 ? 1 : 0;
}

export function moverOf(state: Pick<RaceState, "turn" | "first">): RacePlayer {
  return state.turn % 2 === 0 ? state.first : other(state.first);
}

export function judgeOf(state: Pick<RaceState, "turn" | "first">): RacePlayer {
  return other(moverOf(state));
}

export function fullHand(): number[] {
  return [...CARD_VALUES];
}

export function createRace(first: RacePlayer = 0): RaceState {
  const positions: [number, number] = [0, 0];
  positions[other(first)] = SECOND_START;
  return {
    turn: 0,
    first,
    step: "declare",
    positions,
    hands: [fullHand(), fullHand()],
    cycles: [0, 0],
    pending: null,
    last: null,
    history: [],
    winner: null,
  };
}

/** 宣言がうそか（カードの数より大きく言ったか）。少なめに言うのは正直 */
export function isLie(card: number, declared: number): boolean {
  return declared > card;
}

export function canDeclare(state: RaceState, card: number, declared: number): boolean {
  if (state.step !== "declare") return false;
  if (!Number.isInteger(declared) || declared < 1 || declared > MAX_DECLARE) return false;
  return state.hands[moverOf(state)].includes(card);
}

/** カードを1枚伏せて「◯マス進む」と宣言する */
export function declareMove(state: RaceState, card: number, declared: number): RaceState | null {
  if (!canDeclare(state, card, declared)) return null;
  return { ...state, step: "judge", pending: { card, declared } };
}

/** 判定の結果、両者の位置がどう動くか */
export function judgeOutcome(card: number, declared: number, judgement: Judgement): RaceOutcome {
  if (judgement === "believe") return "believed";
  return isLie(card, declared) ? "lie" : "honest";
}

export function applyOutcome(
  positions: readonly [number, number],
  mover: RacePlayer,
  declared: number,
  outcome: RaceOutcome
): [number, number] {
  const next = [...positions] as [number, number];
  if (outcome === "lie") {
    next[mover] = Math.max(0, next[mover] - RACE_PENALTY);
  } else {
    next[mover] += declared;
    if (outcome === "honest") {
      const judge = other(mover);
      next[judge] = Math.max(0, next[judge] - RACE_PENALTY);
    }
  }
  return next;
}

/** 相手が信じるか疑うかを決める。位置が動き、ゴールに着けば勝ち */
export function judge(state: RaceState, judgement: Judgement): RaceState | null {
  if (state.step !== "judge" || state.pending === null) return null;
  const mover = moverOf(state);
  const { card, declared } = state.pending;
  const outcome = judgeOutcome(card, declared, judgement);
  const positions = applyOutcome(state.positions, mover, declared, outcome);

  const hands = [...state.hands] as [number[], number[]];
  const cycles = [...state.cycles] as [number, number];
  const rest = hands[mover].filter((c) => c !== card);
  const entry: RacePlay = { turn: state.turn, player: mover, cycle: cycles[mover], card, declared, judgement, outcome };
  if (rest.length === 0) {
    hands[mover] = fullHand();
    cycles[mover] += 1;
  } else {
    hands[mover] = rest;
  }

  const won = positions[mover] >= RACE_GOAL;
  return {
    ...state,
    step: won ? "over" : "reveal",
    positions,
    hands,
    cycles,
    pending: null,
    last: entry,
    history: [...state.history, entry],
    winner: won ? mover : null,
  };
}

/** 結果を見終えたら相手の手番へ */
export function nextTurn(state: RaceState): RaceState | null {
  if (state.step !== "reveal") return null;
  return { ...state, turn: state.turn + 1, step: "declare" };
}

/** 判定でカードが表になったか（信じたカードは伏せたまま） */
export function isRevealed(play: Pick<RacePlay, "judgement">): boolean {
  return play.judgement === "doubt";
}

/** ある人の、いまの巡目に出したカード（相手から見える形） */
export function currentCyclePlays(state: Pick<RaceState, "history" | "cycles">, player: RacePlayer): RacePlay[] {
  return state.history.filter((p) => p.player === player && p.cycle === state.cycles[player]);
}

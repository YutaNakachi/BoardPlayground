/**
 * 三つ場取り。1〜9の札を3回に分けて左・中・右の場に伏せて置き、場ごとの合計を比べる。
 * 3戦して勝ち数の多い方が勝ち。仕様: docs/three-fields.md
 */

export type FieldsPlayer = 0 | 1;

export const CARD_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export const FIELD_COUNT = 3;
/** 1戦で札を置く回数 */
export const ROUNDS_PER_BATTLE = 3;
/** 1試合の戦数（2勝しても打ち切らない） */
export const BATTLES_PER_MATCH = 3;
export const FIELD_NAMES = ["左", "中", "右"] as const;

/** 左・中・右の場に置く札（1回分） */
export type Placement = [number, number, number];

/** 場の持ち主。null は同点 */
export type FieldOwner = FieldsPlayer | null;

export type BattleResult = {
  /** 場ごとの合計 [プレイヤー][場] */
  totals: [Placement, Placement];
  fieldOwners: [FieldOwner, FieldOwner, FieldOwner];
  /** null は引き分け */
  winner: FieldOwner;
};

export type FieldsStep = "place" | "battle-end" | "over";

export type ThreeFieldsState = {
  /** 0 始まりの戦番号 */
  battle: number;
  /** 0 始まりの回（この戦で表にした回数） */
  round: number;
  step: FieldsStep;
  /** 残りの札（小さい順） */
  hands: [number[], number[]];
  /** この戦で表にした置き方 [プレイヤー][回] */
  revealed: [Placement[], Placement[]];
  /** 伏せて確定した置き方（相手が置き終えるまで非公開） */
  pending: [Placement | null, Placement | null];
  /** 終わった戦の結果 */
  results: BattleResult[];
};

export function other(player: FieldsPlayer): FieldsPlayer {
  return player === 0 ? 1 : 0;
}

export function fullHand(): number[] {
  return [...CARD_VALUES];
}

export function createThreeFields(): ThreeFieldsState {
  return {
    battle: 0,
    round: 0,
    step: "place",
    hands: [fullHand(), fullHand()],
    revealed: [[], []],
    pending: [null, null],
    results: [],
  };
}

/** 残りの札から、3つの場に1枚ずつ置けるか（同じ札は2つの場に置けない） */
export function isLegalPlacement(hand: readonly number[], placement: readonly number[]): placement is Placement {
  if (placement.length !== FIELD_COUNT) return false;
  if (new Set(placement).size !== FIELD_COUNT) return false;
  return placement.every((c) => hand.includes(c));
}

/** 残りの札からの置き方をすべて（順序つき） */
export function legalPlacements(hand: readonly number[]): Placement[] {
  const out: Placement[] = [];
  for (const a of hand) {
    for (const b of hand) {
      if (b === a) continue;
      for (const c of hand) {
        if (c === a || c === b) continue;
        out.push([a, b, c]);
      }
    }
  }
  return out;
}

/** 表にした置き方から、場ごとの合計 */
export function fieldTotals(rows: readonly (readonly number[])[]): Placement {
  const t: Placement = [0, 0, 0];
  for (const row of rows) for (let f = 0; f < FIELD_COUNT; f++) t[f] += row[f]!;
  return t;
}

/** 場ごとの持ち主（合計が大きい方。同点はどちらのものでもない） */
export function fieldOwners(a: readonly number[], b: readonly number[]): [FieldOwner, FieldOwner, FieldOwner] {
  const owner = (f: number): FieldOwner => (a[f]! > b[f]! ? 0 : a[f]! < b[f]! ? 1 : null);
  return [owner(0), owner(1), owner(2)];
}

/** 2つ以上の場を取った方が戦の勝ち。どちらも届かなければ引き分け */
export function battleWinner(owners: readonly FieldOwner[]): FieldOwner {
  const count = (p: FieldsPlayer) => owners.filter((o) => o === p).length;
  if (count(0) >= 2) return 0;
  if (count(1) >= 2) return 1;
  return null;
}

export function resolveBattle(rows0: readonly Placement[], rows1: readonly Placement[]): BattleResult {
  const totals: [Placement, Placement] = [fieldTotals(rows0), fieldTotals(rows1)];
  const owners = fieldOwners(totals[0], totals[1]);
  return { totals, fieldOwners: owners, winner: battleWinner(owners) };
}

/** 勝った戦の数 */
export function battleWins(results: readonly BattleResult[]): [number, number] {
  return [results.filter((r) => r.winner === 0).length, results.filter((r) => r.winner === 1).length];
}

/** 3戦の勝ち数で決める。同数なら null（引き分け） */
export function matchWinner(results: readonly BattleResult[]): FieldOwner {
  const [w0, w1] = battleWins(results);
  return w0 > w1 ? 0 : w1 > w0 ? 1 : null;
}

export function lastResult(state: ThreeFieldsState): BattleResult | null {
  return state.results[state.results.length - 1] ?? null;
}

/**
 * 伏せて置く（確定）。2人とも置き終えたら同時に表にする。
 * 置けないとき（手番外・確定済み・非合法）は null。
 */
export function submitPlacement(
  state: ThreeFieldsState,
  player: FieldsPlayer,
  placement: readonly number[]
): ThreeFieldsState | null {
  if (state.step !== "place" || state.pending[player] !== null) return null;
  if (!isLegalPlacement(state.hands[player], placement)) return null;
  const pending: [Placement | null, Placement | null] = [...state.pending];
  pending[player] = [...placement] as Placement;
  if (pending[0] === null || pending[1] === null) return { ...state, pending };
  return reveal(state, pending[0], pending[1]);
}

function reveal(state: ThreeFieldsState, p0: Placement, p1: Placement): ThreeFieldsState {
  const hands: [number[], number[]] = [
    state.hands[0].filter((c) => !p0.includes(c)),
    state.hands[1].filter((c) => !p1.includes(c)),
  ];
  const revealed: [Placement[], Placement[]] = [
    [...state.revealed[0], p0],
    [...state.revealed[1], p1],
  ];
  const round = state.round + 1;
  if (round < ROUNDS_PER_BATTLE) {
    return { ...state, round, hands, revealed, pending: [null, null] };
  }
  const results = [...state.results, resolveBattle(revealed[0], revealed[1])];
  return {
    ...state,
    round,
    hands,
    revealed,
    pending: [null, null],
    results,
    step: results.length >= BATTLES_PER_MATCH ? "over" : "battle-end",
  };
}

/** 次の戦へ。札は毎戦リセット */
export function nextBattle(state: ThreeFieldsState): ThreeFieldsState | null {
  if (state.step !== "battle-end") return null;
  return {
    ...state,
    battle: state.battle + 1,
    round: 0,
    step: "place",
    hands: [fullHand(), fullHand()],
    revealed: [[], []],
    pending: [null, null],
  };
}

/** CPU に渡す、ある席から見える情報だけ。相手が伏せた札は含めない */
export type ThreeFieldsView = {
  /** 0 始まりの回 */
  round: number;
  battle: number;
  myHand: number[];
  oppHand: number[];
  /** 表になった自分の置き方（回ごと） */
  myRows: Placement[];
  oppRows: Placement[];
  /** [自分, 相手] の勝ち数 */
  wins: [number, number];
};

export function publicView(state: ThreeFieldsState, seat: FieldsPlayer): ThreeFieldsView {
  const opp = other(seat);
  const wins = battleWins(state.results);
  return {
    round: state.round,
    battle: state.battle,
    myHand: [...state.hands[seat]],
    oppHand: [...state.hands[opp]],
    myRows: state.revealed[seat].map((r) => [...r] as Placement),
    oppRows: state.revealed[opp].map((r) => [...r] as Placement),
    wins: [wins[seat], wins[opp]],
  };
}

import type {
  JankenHand,
  JiraiGlicoResult,
  JiraiGlicoState,
  PlayerId,
  RevealedMine,
  RoundEvent,
} from "./types";

export type {
  JankenHand,
  JiraiGlicoResult,
  JiraiGlicoResultReason,
  JiraiGlicoState,
  PlayerId,
  RevealedMine,
  RoundEvent,
} from "./types";

export const GOAL_STEP = 46;
export const MINE_COUNT = 3;
export const MINE_MIN = 1;
export const MINE_MAX = 45;
export const MINE_DROP = 10;
export const MAX_ROUNDS = 200;

export const HANDS: readonly JankenHand[] = ["rock", "scissors", "paper"];

export const HAND_STEPS: Record<JankenHand, number> = {
  rock: 3,
  scissors: 6,
  paper: 6,
};

export const HAND_LABEL: Record<JankenHand, string> = {
  rock: "グー（グリコ）",
  scissors: "チョキ（チヨコレイト）",
  paper: "パー（パイナツプル）",
};

export const HAND_SHORT: Record<JankenHand, string> = {
  rock: "グー",
  scissors: "チョキ",
  paper: "パー",
};

export function otherPlayer(player: PlayerId): PlayerId {
  return player === 0 ? 1 : 0;
}

/** じゃんけん勝敗。あいこは null */
export function jankenWinner(a: JankenHand, b: JankenHand): PlayerId | null {
  if (a === b) return null;
  if (
    (a === "rock" && b === "scissors") ||
    (a === "scissors" && b === "paper") ||
    (a === "paper" && b === "rock")
  ) {
    return 0;
  }
  return 1;
}

export function initialJiraiGlico(): JiraiGlicoState {
  return {
    positions: [0, 0],
    mines: [[], []],
    revealed: [],
    round: 0,
    result: null,
    lastEvent: null,
  };
}

export function isValidMineStep(step: number): boolean {
  return Number.isInteger(step) && step >= MINE_MIN && step <= MINE_MAX;
}

/** 地雷3か所が合法か（重複なし・範囲内） */
export function isValidMineSet(steps: readonly number[]): boolean {
  if (steps.length !== MINE_COUNT) return false;
  const seen = new Set<number>();
  for (const step of steps) {
    if (!isValidMineStep(step) || seen.has(step)) return false;
    seen.add(step);
  }
  return true;
}

export function withMines(
  state: JiraiGlicoState,
  player: PlayerId,
  steps: readonly number[]
): JiraiGlicoState {
  if (state.result || !isValidMineSet(steps)) return state;
  const mines: [number[], number[]] = [
    [...state.mines[0]],
    [...state.mines[1]],
  ];
  mines[player] = [...steps].sort((a, b) => a - b);
  return { ...state, mines, lastEvent: null };
}

export function minesReady(state: JiraiGlicoState): boolean {
  return (
    state.mines[0].length === MINE_COUNT && state.mines[1].length === MINE_COUNT
  );
}

function findActiveOpponentMine(
  revealed: readonly RevealedMine[],
  mines: readonly number[],
  owner: PlayerId,
  step: number
): RevealedMine | "hidden" | null {
  const known = revealed.find((m) => m.owner === owner && m.step === step);
  if (known) return known.disabled ? null : known;
  if (mines.includes(step)) return "hidden";
  return null;
}

function upsertRevealed(
  revealed: readonly RevealedMine[],
  entry: RevealedMine
): RevealedMine[] {
  const idx = revealed.findIndex(
    (m) => m.owner === entry.owner && m.step === entry.step
  );
  if (idx < 0) return [...revealed, entry];
  const next = [...revealed];
  next[idx] = entry;
  return next;
}

function limitResult(positions: [number, number]): JiraiGlicoResult {
  if (positions[0] > positions[1]) return { winner: 0, reason: "limit" };
  if (positions[1] > positions[0]) return { winner: 1, reason: "limit" };
  return { winner: null, reason: "limit" };
}

/**
 * 1回の勝負を適用する。あいこでも lastEvent は更新するが round は増やさない。
 * 非法な手・終局後は state をそのまま返す。
 */
export function resolveJanken(
  state: JiraiGlicoState,
  hand0: JankenHand,
  hand1: JankenHand
): JiraiGlicoState {
  if (state.result || !minesReady(state)) return state;
  if (!HANDS.includes(hand0) || !HANDS.includes(hand1)) return state;

  const winner = jankenWinner(hand0, hand1);
  if (winner === null) {
    const event: RoundEvent = {
      hands: [hand0, hand1],
      winner: null,
      landedStep: null,
      hitOpponentMine: false,
      revealedOwnMine: false,
      finalStep: null,
    };
    return { ...state, lastEvent: event };
  }

  const hands: [JankenHand, JankenHand] = [hand0, hand1];
  const steps = HAND_STEPS[hands[winner]];
  const from = state.positions[winner];
  const landed = from + steps;
  const opponent = otherPlayer(winner);
  let revealed = [...state.revealed];
  let hitOpponentMine = false;
  let revealedOwnMine = false;
  let finalStep = landed;

  const oppHit = findActiveOpponentMine(
    revealed,
    state.mines[opponent],
    opponent,
    landed
  );
  if (oppHit) {
    hitOpponentMine = true;
    finalStep = Math.max(0, landed - MINE_DROP);
    revealed = upsertRevealed(revealed, {
      owner: opponent,
      step: landed,
      disabled: true,
    });
  }

  const ownAtLand = state.mines[winner].includes(landed);
  if (ownAtLand) {
    const already = revealed.find(
      (m) => m.owner === winner && m.step === landed
    );
    if (!already || !already.disabled) {
      revealedOwnMine = true;
      revealed = upsertRevealed(revealed, {
        owner: winner,
        step: landed,
        disabled: already?.disabled ?? false,
      });
    }
  }

  const positions: [number, number] = [...state.positions];
  positions[winner] = finalStep;
  const round = state.round + 1;

  const event: RoundEvent = {
    hands,
    winner,
    landedStep: landed,
    hitOpponentMine,
    revealedOwnMine,
    finalStep,
  };

  if (finalStep >= GOAL_STEP) {
    return {
      ...state,
      positions,
      revealed,
      round,
      lastEvent: event,
      result: { winner, reason: "goal" },
    };
  }

  if (round >= MAX_ROUNDS) {
    return {
      ...state,
      positions,
      revealed,
      round,
      lastEvent: event,
      result: limitResult(positions),
    };
  }

  return {
    ...state,
    positions,
    revealed,
    round,
    lastEvent: event,
    result: null,
  };
}

/** 視点席から見える地雷マーク用 */
export function visibleMinesFor(
  state: JiraiGlicoState,
  viewer: PlayerId | null
): {
  own: number[];
  revealedActive: RevealedMine[];
  revealedDisabled: RevealedMine[];
} {
  const own = viewer === null ? [] : [...state.mines[viewer]];
  const revealedActive = state.revealed.filter((m) => !m.disabled);
  const revealedDisabled = state.revealed.filter((m) => m.disabled);
  return { own, revealedActive, revealedDisabled };
}

/** 相手の未公開地雷を含まない公開情報だけのコピー（CPU 評価用） */
export function publicKnowledge(
  state: JiraiGlicoState,
  forPlayer: PlayerId
): {
  positions: [number, number];
  ownMines: number[];
  revealed: RevealedMine[];
  round: number;
} {
  return {
    positions: [...state.positions],
    ownMines: [...state.mines[forPlayer]],
    revealed: state.revealed.map((m) => ({ ...m })),
    round: state.round,
  };
}

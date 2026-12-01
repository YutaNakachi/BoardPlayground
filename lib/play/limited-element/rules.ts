import {
  ELEMENT_KINDS,
  type ElementHand,
  type ElementKind,
  type PlayerId,
  type PlayerSnapshot,
} from "./types";

export const INITIAL_STARS = 3;
export const INITIAL_PER_KIND = 4;
export const DUEL_MAX_ROUNDS = 12;
export const SURVIVE_STARS = 3;
export const TABLE_PLAYER_COUNT = 4;
export const DUEL_PLAYER_COUNT = 2;

export function emptyHand(): ElementHand {
  return { rock: 0, scissors: 0, paper: 0 };
}

export function fullHand(): ElementHand {
  return {
    rock: INITIAL_PER_KIND,
    scissors: INITIAL_PER_KIND,
    paper: INITIAL_PER_KIND,
  };
}

export function cloneHand(hand: ElementHand): ElementHand {
  return { rock: hand.rock, scissors: hand.scissors, paper: hand.paper };
}

export function handTotal(hand: ElementHand): number {
  return hand.rock + hand.scissors + hand.paper;
}

export function hasKind(hand: ElementHand, kind: ElementKind): boolean {
  return hand[kind] > 0;
}

export function availableKinds(hand: ElementHand): ElementKind[] {
  return ELEMENT_KINDS.filter((kind) => hand[kind] > 0);
}

/** a が b に勝つなら 1、負けるなら -1、あいこなら 0 */
export function compareElements(a: ElementKind, b: ElementKind): -1 | 0 | 1 {
  if (a === b) return 0;
  const beats: Record<ElementKind, ElementKind> = {
    rock: "scissors",
    scissors: "paper",
    paper: "rock",
  };
  return beats[a] === b ? 1 : -1;
}

export function publicBoard(players: readonly PlayerSnapshot[]): ElementHand {
  const totals = emptyHand();
  for (const player of players) {
    if (player.eliminated) continue;
    for (const kind of ELEMENT_KINDS) {
      totals[kind] += player.hand[kind];
    }
  }
  return totals;
}

export function livingSeats(players: readonly PlayerSnapshot[]): PlayerId[] {
  const seats: PlayerId[] = [];
  for (let i = 0; i < players.length; i++) {
    if (!players[i]!.eliminated) seats.push(i as PlayerId);
  }
  return seats;
}

export function livingWithCards(players: readonly PlayerSnapshot[]): PlayerId[] {
  return livingSeats(players).filter((seat) => handTotal(players[seat]!.hand) > 0);
}

export function allCardsExhausted(players: readonly PlayerSnapshot[]): boolean {
  return livingSeats(players).every((seat) => handTotal(players[seat]!.hand) === 0);
}

export function deductCard(hand: ElementHand, kind: ElementKind): ElementHand {
  if (hand[kind] <= 0) {
    throw new Error(`No ${kind} left`);
  }
  return { ...hand, [kind]: hand[kind] - 1 };
}

export function createPlayer(): PlayerSnapshot {
  return {
    stars: INITIAL_STARS,
    hand: fullHand(),
    eliminated: false,
  };
}

/**
 * 生存者をランダムに2人ずつ組む。奇数なら1人が休み。
 * rng は [0,1) を返す関数。
 */
export function pairSurvivors(
  seats: readonly PlayerId[],
  rng: () => number = Math.random
): { pairs: { a: PlayerId; b: PlayerId }[]; bye: PlayerId | null } {
  const pool = [...seats];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  const pairs: { a: PlayerId; b: PlayerId }[] = [];
  let bye: PlayerId | null = null;
  let index = 0;
  while (index + 1 < pool.length) {
    pairs.push({ a: pool[index]!, b: pool[index + 1]! });
    index += 2;
  }
  if (index < pool.length) {
    bye = pool[index]!;
  }
  return { pairs, bye };
}

/** 2人戦で相手の残り手札を確定的に復元する */
export function inferOpponentHand(
  publicTotals: ElementHand,
  myHand: ElementHand
): ElementHand {
  return {
    rock: Math.max(0, publicTotals.rock - myHand.rock),
    scissors: Math.max(0, publicTotals.scissors - myHand.scissors),
    paper: Math.max(0, publicTotals.paper - myHand.paper),
  };
}

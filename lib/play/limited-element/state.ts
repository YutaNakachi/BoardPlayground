import {
  allCardsExhausted,
  availableKinds,
  compareElements,
  createPlayer,
  deductCard,
  DUEL_MAX_ROUNDS,
  DUEL_PLAYER_COUNT,
  livingSeats,
  livingWithCards,
  pairSurvivors,
  publicBoard,
  SURVIVE_STARS,
  TABLE_PLAYER_COUNT,
} from "./rules";
import type {
  DuelPair,
  ElementKind,
  LimitedElementMode,
  LimitedElementState,
  MatchResult,
  PlayerId,
  PlayerSnapshot,
  TableStanding,
} from "./types";

function clonePlayers(players: readonly PlayerSnapshot[]): PlayerSnapshot[] {
  return players.map((player) => ({
    stars: player.stars,
    hand: { ...player.hand },
    eliminated: player.eliminated,
  }));
}

function cloneState(state: LimitedElementState): LimitedElementState {
  return {
    ...state,
    players: clonePlayers(state.players),
    activePair: state.activePair ? { ...state.activePair } : null,
    pendingPairs: state.pendingPairs.map((pair) => ({ ...pair })),
    commits: { ...state.commits },
    lastReveal: state.lastReveal
      ? {
          ...state.lastReveal,
          pair: { ...state.lastReveal.pair },
          plays: [...state.lastReveal.plays],
        }
      : null,
    pairHandSnapshot: Object.fromEntries(
      Object.entries(state.pairHandSnapshot).map(([seat, hand]) => [
        seat,
        { ...hand },
      ])
    ) as LimitedElementState["pairHandSnapshot"],
    result: state.result
      ? {
          ...state.result,
          winners: [...state.result.winners],
          standings: state.result.standings?.map((row) => ({ ...row })),
          human: state.result.human ? { ...state.result.human } : undefined,
        }
      : null,
  };
}

function snapshotPairHands(
  players: readonly PlayerSnapshot[],
  pair: DuelPair
): LimitedElementState["pairHandSnapshot"] {
  return {
    [pair.a]: { ...players[pair.a]!.hand },
    [pair.b]: { ...players[pair.b]!.hand },
  };
}

function buildTableStandings(players: readonly PlayerSnapshot[]): TableStanding[] {
  const rows: Omit<TableStanding, "rank">[] = players.map((player, seat) => ({
    seat: seat as PlayerId,
    stars: player.stars,
    survived: !player.eliminated && player.stars >= SURVIVE_STARS,
    eliminated: player.eliminated,
  }));
  rows.sort((a, b) => {
    if (b.stars !== a.stars) return b.stars - a.stars;
    return a.seat - b.seat;
  });
  const standings: TableStanding[] = [];
  for (let i = 0; i < rows.length; i++) {
    const prev = standings[i - 1];
    const row = rows[i]!;
    const rank = prev && prev.stars === row.stars ? prev.rank : i + 1;
    standings.push({ ...row, rank });
  }
  return standings;
}

function finishDuel(state: LimitedElementState): LimitedElementState {
  const next = cloneState(state);
  const [p0, p1] = next.players;
  if (!p0 || !p1) {
    next.phase = "game-over";
    next.result = { winners: [], draw: true };
    next.selectingSeat = null;
    next.activePair = null;
    return next;
  }

  if (p0.eliminated && !p1.eliminated) {
    next.phase = "game-over";
    next.result = { winners: [1], draw: false };
  } else if (p1.eliminated && !p0.eliminated) {
    next.phase = "game-over";
    next.result = { winners: [0], draw: false };
  } else if (p0.stars > p1.stars) {
    next.phase = "game-over";
    next.result = { winners: [0], draw: false };
  } else if (p1.stars > p0.stars) {
    next.phase = "game-over";
    next.result = { winners: [1], draw: false };
  } else {
    next.phase = "game-over";
    next.result = { winners: [], draw: true };
  }
  next.selectingSeat = null;
  next.activePair = null;
  next.commits = {};
  return next;
}

function finishTable(state: LimitedElementState): LimitedElementState {
  const next = cloneState(state);
  const standings = buildTableStandings(next.players);
  const topStars = standings[0]?.stars ?? 0;
  const winners = standings
    .filter((row) => row.stars === topStars && topStars > 0)
    .map((row) => row.seat);
  const humanRow = standings.find((row) => row.seat === 0);
  next.phase = "game-over";
  next.result = {
    winners,
    draw: winners.length !== 1,
    standings,
    human: humanRow
      ? {
          seat: 0,
          survived: humanRow.survived,
          eliminated: humanRow.eliminated,
          rank: humanRow.rank,
          stars: humanRow.stars,
        }
      : undefined,
  };
  next.selectingSeat = null;
  next.activePair = null;
  next.commits = {};
  next.pendingPairs = [];
  return next;
}

function endMatch(state: LimitedElementState): LimitedElementState {
  return state.mode === "duel" ? finishDuel(state) : finishTable(state);
}

function shouldEndAfterReveal(state: LimitedElementState): boolean {
  if (state.mode === "duel") {
    if (livingSeats(state.players).length < 2) return true;
    if (state.round >= state.maxRounds) return true;
    return false;
  }
  if (livingWithCards(state.players).length < 2) return true;
  if (allCardsExhausted(state.players)) return true;
  return false;
}

function beginPair(
  state: LimitedElementState,
  pair: DuelPair,
  selectingSeat: PlayerId,
  lastReveal: LimitedElementState["lastReveal"]
): LimitedElementState {
  const next = cloneState(state);
  next.phase = "selecting";
  next.activePair = pair;
  next.pendingPairs = state.pendingPairs;
  next.commits = {};
  next.lastReveal = lastReveal;
  next.selectingSeat = selectingSeat;
  next.pairHandSnapshot = snapshotPairHands(next.players, pair);
  return next;
}

function advanceTable(
  state: LimitedElementState,
  rng: () => number,
  lastReveal: LimitedElementState["lastReveal"]
): LimitedElementState {
  if (shouldEndAfterReveal(state)) {
    const ended = endMatch(state);
    ended.lastReveal = lastReveal;
    return ended;
  }
  if (state.pendingPairs.length > 0) {
    const [nextPair, ...rest] = state.pendingPairs;
    const next = cloneState(state);
    next.pendingPairs = rest;
    return beginPair(next, nextPair!, nextPair!.a, lastReveal);
  }

  const seats = livingWithCards(state.players);
  if (seats.length < 2) {
    const ended = endMatch(state);
    ended.lastReveal = lastReveal;
    return ended;
  }
  const { pairs, bye } = pairSurvivors(seats, rng);
  if (pairs.length === 0) {
    const ended = endMatch(state);
    ended.lastReveal = lastReveal;
    return ended;
  }
  const [first, ...rest] = pairs;
  const next = cloneState(state);
  next.round = state.round + 1;
  next.pendingPairs = rest;
  next.byeSeat = bye;
  return beginPair(next, first!, first!.a, lastReveal);
}

function advanceDuel(
  state: LimitedElementState,
  lastReveal: LimitedElementState["lastReveal"]
): LimitedElementState {
  if (shouldEndAfterReveal(state)) {
    const ended = endMatch(state);
    ended.lastReveal = lastReveal;
    return ended;
  }
  const next = cloneState(state);
  next.round = state.round + 1;
  next.phase = "selecting";
  next.activePair = { a: 0, b: 1 };
  next.commits = {};
  next.lastReveal = lastReveal;
  next.selectingSeat = 0;
  next.pairHandSnapshot = snapshotPairHands(next.players, next.activePair);
  return next;
}

export function createLimitedElement(
  mode: LimitedElementMode,
  options?: { rng?: () => number }
): LimitedElementState {
  const rng = options?.rng ?? Math.random;
  const count = mode === "duel" ? DUEL_PLAYER_COUNT : TABLE_PLAYER_COUNT;
  const players = Array.from({ length: count }, () => createPlayer());

  if (mode === "duel") {
    const pair: DuelPair = { a: 0, b: 1 };
    return {
      mode,
      phase: "selecting",
      players,
      round: 1,
      maxRounds: DUEL_MAX_ROUNDS,
      activePair: pair,
      pendingPairs: [],
      byeSeat: null,
      commits: {},
      lastReveal: null,
      selectingSeat: 0,
      pairHandSnapshot: snapshotPairHands(players, pair),
      result: null,
    };
  }

  const seats = livingWithCards(players) as PlayerId[];
  const { pairs, bye } = pairSurvivors(seats, rng);
  const [first, ...rest] = pairs;
  return {
    mode,
    phase: "selecting",
    players,
    round: 1,
    maxRounds: DUEL_MAX_ROUNDS,
    activePair: first ?? null,
    pendingPairs: rest,
    byeSeat: bye,
    commits: {},
    lastReveal: null,
    selectingSeat: first?.a ?? 0,
    pairHandSnapshot: first ? snapshotPairHands(players, first) : {},
    result: null,
  };
}

export function getPublicBoard(state: LimitedElementState) {
  return publicBoard(state.players);
}

export function canCommit(
  state: LimitedElementState,
  seat: PlayerId,
  kind: ElementKind
): boolean {
  if (state.phase !== "selecting") return false;
  if (!state.activePair) return false;
  if (seat !== state.activePair.a && seat !== state.activePair.b) return false;
  if (state.selectingSeat !== seat) return false;
  if (state.commits[seat] !== undefined) return false;
  const player = state.players[seat];
  if (!player || player.eliminated) return false;
  return availableKinds(player.hand).includes(kind);
}

/**
 * カードを確定する。両者が揃ったら phase を revealing にする（解決は applyReveal）。
 */
export function commitPlay(
  state: LimitedElementState,
  seat: PlayerId,
  kind: ElementKind
): LimitedElementState | null {
  if (!canCommit(state, seat, kind)) return null;
  const next = cloneState(state);
  const player = next.players[seat]!;
  player.hand = deductCard(player.hand, kind);
  next.commits[seat] = kind;
  // 新しい勝負の最初の確定で前回の公開を消す
  if (Object.keys(next.commits).length === 1) {
    next.lastReveal = null;
  }

  const pair = next.activePair!;
  const bothReady =
    next.commits[pair.a] !== undefined && next.commits[pair.b] !== undefined;

  if (bothReady) {
    next.phase = "revealing";
    next.selectingSeat = null;
    return next;
  }

  const other: PlayerId = seat === pair.a ? pair.b : pair.a;
  next.selectingSeat = other;
  return next;
}

/**
 * revealing 中の公開結果を確定し、星の移動・脱落を反映する。
 * 次の selecting または game-over へ進める。
 */
export function applyReveal(
  state: LimitedElementState,
  options?: { rng?: () => number }
): LimitedElementState {
  if (state.phase !== "revealing" || !state.activePair) {
    return state;
  }
  const rng = options?.rng ?? Math.random;
  const pair = state.activePair;
  const playA = state.commits[pair.a];
  const playB = state.commits[pair.b];
  if (playA === undefined || playB === undefined) return state;

  const next = cloneState(state);
  const cmp = compareElements(playA, playB);
  let winner: PlayerId | null = null;
  let loser: PlayerId | null = null;

  if (cmp === 1) {
    winner = pair.a;
    loser = pair.b;
  } else if (cmp === -1) {
    winner = pair.b;
    loser = pair.a;
  }

  if (winner !== null && loser !== null) {
    const winPlayer = next.players[winner]!;
    const losePlayer = next.players[loser]!;
    if (losePlayer.stars > 0) {
      losePlayer.stars -= 1;
      winPlayer.stars += 1;
    }
    if (losePlayer.stars <= 0) {
      losePlayer.stars = 0;
      losePlayer.eliminated = true;
      losePlayer.hand = { rock: 0, scissors: 0, paper: 0 };
      if (next.mode === "table") {
        next.pendingPairs = next.pendingPairs.filter(
          (p) => p.a !== loser && p.b !== loser
        );
        if (next.byeSeat === loser) next.byeSeat = null;
      }
    }
  }

  const lastReveal = {
    pair: { ...pair },
    plays: [playA, playB] as [ElementKind, ElementKind],
    winner,
    loser,
  };
  next.lastReveal = lastReveal;
  next.commits = {};

  if (next.mode === "duel") {
    return advanceDuel(next, lastReveal);
  }
  return advanceTable(next, rng, lastReveal);
}

/**
 * revealing を経由せず、確定直後に解決まで進める（テスト・CPU一括用）。
 */
export function commitAndResolve(
  state: LimitedElementState,
  seat: PlayerId,
  kind: ElementKind,
  options?: { rng?: () => number }
): LimitedElementState | null {
  const committed = commitPlay(state, seat, kind);
  if (!committed) return null;
  if (committed.phase === "revealing") {
    return applyReveal(committed, options);
  }
  return committed;
}

export function legalKindsForSeat(
  state: LimitedElementState,
  seat: PlayerId
): ElementKind[] {
  const player = state.players[seat];
  if (!player || player.eliminated) return [];
  return availableKinds(player.hand);
}

export function isHumanInActivePair(
  state: LimitedElementState,
  humanSeat: PlayerId = 0
): boolean {
  if (!state.activePair) return false;
  return state.activePair.a === humanSeat || state.activePair.b === humanSeat;
}

export type { MatchResult };

export type Player = {
  id: number;
  cpu: boolean;
  life: number;
  stars: number;
  wins: number;
  distance: number;
  bluff: boolean;
  last?: number;
};
export type Card = { value: number; high: boolean };
type Seat = Player & { hand?: number[]; card?: Card; vote?: number };
export type Round = {
  final: boolean;
  round: number;
  cards: number[];
  seats: Seat[];
  redraw?: number;
};
export type Result = {
  round: number;
  final: boolean;
  cards: number[];
  rows: (Player & { vote: number; card?: Card; gap: number; lost: boolean; closest: boolean })[];
  average: number;
  target: number;
  winners?: number[];
};
export type Match = Round & { history: Result[]; result?: Result };

export const LOW = [10, 20, 30];
export const HIGH = [70, 80, 90];
const PUBLIC = [30, 50, 70];
const draw = (values: number[]) => values[Math.floor(Math.random() * values.length)];
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

// 6票の平均 × 0.8 = 合計 × 2/15。差は15倍した整数で累積する。
export function calculate(votes: number[], cards: number[]) {
  const all = [...votes, ...cards];
  if (all.length !== 6 || all.some(n => !Number.isInteger(n) || n < 0 || n > 100)) {
    throw new Error("Expected six integer votes in range");
  }
  const total = sum(all);
  const gaps = votes.map(n => Math.abs(n * 15 - 2 * total));
  return { average: total / 6, target: total * 2 / 15, gaps };
}

export function scoreRound(round: Round): Result {
  const { seats, cards, final } = round;
  const votes = seats.map(s => s.vote!);
  const marks = final ? [...cards, ...seats.map(s => s.card!.value)] : cards;
  const { average, target, gaps } = calculate(votes, marks);
  const best = Math.min(...gaps);
  const worst = Math.max(...gaps);
  const totals = seats.map((s, i) => s.distance + gaps[i]);
  const last = Math.max(...totals.filter((_, i) => gaps[i] === worst));
  const rows = seats.map(({ id, cpu, life, stars, wins, bluff, card }, i) => {
    const closest = gaps[i] === best;
    const lost = !final && gaps[i] === worst && totals[i] === last;
    const lied = card && (card.value > 50) !== card.high;
    return {
      id, cpu, card, closest, lost, gap: gaps[i], vote: votes[i], last: votes[i],
      distance: totals[i], life: life - Number(lost), bluff: bluff && !lied,
      stars: stars + Number(!final && closest),
      wins: wins + Number(final && closest && best !== worst),
    };
  });
  let winners: number[] | undefined;
  if (final && (round.round >= 5 || rows.some(s => s.wins >= 2))) {
    const [a, b] = rows;
    const diff = a.wins - b.wins || b.distance - a.distance;
    winners = diff === 0 ? [a.id, b.id] : [diff > 0 ? a.id : b.id];
  } else if (!final) {
    const alive = rows.filter(s => s.life > 0);
    if (alive.length <= 1) winners = (alive.length ? alive : rows).map(s => s.id);
  }
  return { cards, rows, final, round: round.round, average, target, winners };
}

// CPUは自分の札と公開された宣言だけを使い、プレイヤーの投票前に確定する。
function cpuPick(player: Player, players: Player[], cards: number[], own?: number, claim?: boolean) {
  const spread = [4, 10, 6, 13, 8][player.id];
  const noise = (Math.random() - 0.5) * spread;
  if (own !== undefined) {
    const other = players.find(p => p.id !== player.id)!;
    const suspect = other.bluff && Math.random() < (player.id % 2 ? 0.32 : 0.47);
    const guess = draw(claim !== suspect ? HIGH : LOW);
    return clamp((sum(cards) + own + guess) * 2 / 11 + noise);
  }
  const estimates = players.filter(p => p.id !== player.id).map(p => p.last ?? 50);
  return clamp((sum(cards) + sum(estimates)) * 2 / 13 + noise);
}

function startVoting(game: Match): Match {
  const players = game.seats.map(({ id, cpu, last, bluff, wins, distance, life, stars }) =>
    ({ id, cpu, last, bluff, wins, distance, life, stars }));
  const seats = game.seats.map(s => {
    if (!s.cpu) return s;
    const claim = game.seats.find(other => other.id !== s.id)?.card?.high;
    return { ...s, vote: cpuPick(players.find(p => p.id === s.id)!, players, game.cards, s.card?.value, claim) };
  });
  return { ...game, seats };
}

function deal(game: Match): Match {
  if (!game.final) return startVoting(game);
  const seats = game.seats.map(s => {
    const hand = [draw(LOW), draw(HIGH)];
    if (!s.cpu) return { ...s, hand };
    const value = draw(hand);
    const lie = s.bluff && Math.random() < (game.round === 1 ? 0.35 : 0.55);
    return { ...s, card: { value, high: (value > 50) !== lie } };
  });
  const next = { ...game, seats };
  return seats.every(s => s.card) ? startVoting(next) : next;
}

function begin(seats: Player[], round: number, history: Result[]): Match {
  const final = seats.length === 2;
  const cards = Array.from({ length: final ? 2 : 6 - seats.length }, () => draw(PUBLIC));
  const game = { seats, cards, round, final, history };
  if (final && round === 1 && seats[0].stars !== seats[1].stars) {
    const leader = seats[0].stars > seats[1].stars ? seats[0] : seats[1];
    if (!leader.cpu) return { ...game, redraw: leader.id };
    const low = cards.indexOf(30);
    if (low >= 0) cards[low] = draw(PUBLIC);
  }
  return deal(game);
}

export function startMatch(humans: number, finalOnly: boolean): Match {
  const count = finalOnly ? 2 : 5;
  if (!Number.isInteger(humans) || humans < 1 || humans > count) throw new Error("Invalid seat count");
  return begin(Array.from({ length: count }, (_, id) => ({
    id, cpu: id >= humans, life: 2, distance: 0, bluff: true, stars: 0, wins: 0,
  })), 1, []);
}

export function currentSeat(game: Match) {
  if (game.result) return undefined;
  if (game.redraw !== undefined) return game.seats.find(s => s.id === game.redraw);
  if (game.final) {
    const choosing = game.seats.find(s => !s.card);
    if (choosing) return choosing;
  }
  return game.seats.find(s => s.vote === undefined);
}

export type Move = { kind: "redraw"; index: number } | { kind: "card"; value: number; lie: boolean }
  | { kind: "vote"; value: number };

export function commit(game: Match, id: number, move: Move, simultaneous = false): Match {
  const turn = currentSeat(game);
  if (!turn || (!simultaneous && turn.id !== id)) return game;
  const seat = game.seats.find(s => s.id === id);
  if (!seat || seat.cpu || seat.vote !== undefined) return game;
  // 同時入力でも引き直しは権利者だけ。全員の宣言が揃うまで投票はできない。
  if (game.redraw !== undefined && game.redraw !== id) return game;
  if (game.final && !turn.card && seat.card) return game;
  if (game.redraw !== undefined) {
    if (move.kind !== "redraw" || ![-1, 0, 1].includes(move.index)) return game;
    const cards = game.cards.map((v, i) => i === move.index ? draw(PUBLIC) : v);
    return deal({ ...game, redraw: undefined, cards });
  }
  if (game.final && !seat.card) {
    if (move.kind !== "card" || !seat.hand?.includes(move.value) || typeof move.lie !== "boolean" || (move.lie && !seat.bluff)) return game;
    const card = { value: move.value, high: (move.value > 50) !== move.lie };
    const seats = game.seats.map(s => s.id === id ? { ...s, hand: undefined, card } : s);
    const next = { ...game, seats };
    return seats.every(s => s.card) ? startVoting(next) : next;
  }
  if (move.kind !== "vote" || !Number.isInteger(move.value) || move.value < 0 || move.value > 100) return game;
  const seats = game.seats.map(s => s.id === id ? { ...s, vote: move.value } : s);
  const next = { ...game, seats };
  return currentSeat(next) ? next : { ...next, result: scoreRound(next) };
}

export function advance(game: Match): Match {
  let result = game.result;
  if (!result || result.winners) return game;
  const history = [...game.history, result];
  for (;;) {
    const alive = result.rows.filter(s => s.life > 0);
    const entering = !result.final && alive.length === 2;
    const seats = alive.map(({ id, cpu, life, wins, stars, bluff, last, distance }) =>
      ({ id, cpu, life, wins, stars, bluff, last, distance: entering ? 0 : distance }));
    const next = begin(seats, entering ? 1 : result.round + 1, history);
    if (currentSeat(next)) return next;
    result = scoreRound(next);
    if (result.winners) return { ...next, result };
    history.push(result);
  }
}

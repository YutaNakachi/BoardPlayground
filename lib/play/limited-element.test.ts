import assert from "node:assert/strict";
import { chooseMove } from "./limited-element/ai";
import {
  compareElements,
  DUEL_MAX_ROUNDS,
  fullHand,
  handTotal,
  inferOpponentHand,
  INITIAL_STARS,
  pairSurvivors,
  publicBoard,
} from "./limited-element/rules";
import {
  applyReveal,
  canCommit,
  commitAndResolve,
  commitPlay,
  createLimitedElement,
  getPublicBoard,
} from "./limited-element/state";
import type { LimitedElementState, PlayerId } from "./limited-element/types";

assert.equal(compareElements("rock", "scissors"), 1);
assert.equal(compareElements("scissors", "paper"), 1);
assert.equal(compareElements("paper", "rock"), 1);
assert.equal(compareElements("rock", "rock"), 0);
assert.equal(compareElements("rock", "paper"), -1);

assert.deepEqual(inferOpponentHand(fullHand(), fullHand()), {
  rock: 0,
  scissors: 0,
  paper: 0,
});
assert.deepEqual(
  inferOpponentHand(
    { rock: 4, scissors: 4, paper: 4 },
    { rock: 2, scissors: 1, paper: 0 }
  ),
  { rock: 2, scissors: 3, paper: 4 }
);

{
  const seats: PlayerId[] = [0, 1, 2, 3];
  let i = 0;
  const seq = [0.1, 0.9, 0.2, 0.8];
  const { pairs, bye } = pairSurvivors(seats, () => seq[i++] ?? 0);
  assert.equal(pairs.length, 2);
  assert.equal(bye, null);
  const used = new Set(pairs.flatMap((p) => [p.a, p.b]));
  assert.equal(used.size, 4);
}

{
  const { pairs, bye } = pairSurvivors([0, 1, 2], () => 0);
  assert.equal(pairs.length, 1);
  assert.ok(bye !== null);
}

const duel = createLimitedElement("duel");
assert.equal(duel.mode, "duel");
assert.equal(duel.players.length, 2);
assert.equal(duel.round, 1);
assert.equal(duel.maxRounds, DUEL_MAX_ROUNDS);
assert.equal(duel.players[0]!.stars, INITIAL_STARS);
assert.equal(handTotal(duel.players[0]!.hand), 12);
assert.deepEqual(getPublicBoard(duel), {
  rock: 8,
  scissors: 8,
  paper: 8,
});

assert.equal(canCommit(duel, 0, "rock"), true);
assert.equal(canCommit(duel, 1, "rock"), false);

const afterP0 = commitPlay(duel, 0, "rock");
assert.ok(afterP0);
assert.equal(afterP0!.commits[0], "rock");
assert.equal(afterP0!.players[0]!.hand.rock, 3);
assert.equal(afterP0!.selectingSeat, 1);
assert.equal(afterP0!.phase, "selecting");
assert.deepEqual(publicBoard(afterP0!.players), {
  rock: 7,
  scissors: 8,
  paper: 8,
});

const both = commitPlay(afterP0!, 1, "scissors");
assert.ok(both);
assert.equal(both!.phase, "revealing");
assert.equal(both!.commits[0], "rock");
assert.equal(both!.commits[1], "scissors");

const resolved = applyReveal(both!);
assert.equal(resolved.phase, "selecting");
assert.equal(resolved.round, 2);
assert.equal(resolved.players[0]!.stars, 4);
assert.equal(resolved.players[1]!.stars, 2);
assert.equal(resolved.lastReveal?.winner, 0);
assert.equal(resolved.lastReveal?.loser, 1);

{
  // あいこ
  let state = createLimitedElement("duel");
  state = commitPlay(state, 0, "paper")!;
  state = commitPlay(state, 1, "paper")!;
  state = applyReveal(state);
  assert.equal(state.players[0]!.stars, 3);
  assert.equal(state.players[1]!.stars, 3);
  assert.equal(state.lastReveal?.winner, null);
}

{
  // 星0で即負け
  let state = createLimitedElement("duel");
  state.players[1]!.stars = 1;
  state = commitAndResolve(state, 0, "rock")!;
  state = commitAndResolve(state, 1, "scissors")!;
  assert.equal(state.phase, "game-over");
  assert.deepEqual(state.result?.winners, [0]);
  assert.equal(state.players[1]!.eliminated, true);
  assert.equal(handTotal(state.players[1]!.hand), 0);
}

{
  // 12回で星が多い方
  let state = createLimitedElement("duel");
  for (let r = 0; r < DUEL_MAX_ROUNDS; r++) {
    assert.equal(state.phase, "selecting");
    const a = state.players[0]!.hand.rock > 0 ? "rock" : state.players[0]!.hand.scissors > 0 ? "scissors" : "paper";
    const b = state.players[1]!.hand.paper > 0 ? "paper" : state.players[1]!.hand.rock > 0 ? "rock" : "scissors";
    // 可能な手で埋める（勝敗は問わない）
    const kind0 = (["rock", "scissors", "paper"] as const).find(
      (k) => state.players[0]!.hand[k] > 0
    )!;
    const kind1 = (["rock", "scissors", "paper"] as const).find(
      (k) => state.players[1]!.hand[k] > 0
    )!;
    void a;
    void b;
    state = commitAndResolve(state, 0, kind0)!;
    state = commitAndResolve(state, 1, kind1)!;
  }
  assert.equal(state.phase, "game-over");
  assert.ok(state.result);
  if (state.players[0]!.stars === state.players[1]!.stars) {
    assert.equal(state.result!.draw, true);
  } else {
    assert.equal(state.result!.draw, false);
    assert.equal(state.result!.winners.length, 1);
  }
}

{
  // テーブル：固定乱数で組分け
  let i = 0;
  const seq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const rng = () => seq[i++] ?? 0;
  let state = createLimitedElement("table", { rng });
  assert.equal(state.players.length, 4);
  assert.ok(state.activePair);
  assert.equal(state.pendingPairs.length, 1);

  // 人間 vs 相手を1回解決
  const pair = state.activePair!;
  state = commitAndResolve(state, pair.a, "rock", { rng })!;
  state = commitAndResolve(state, pair.b, "scissors", { rng })!;
  assert.ok(state.phase === "selecting" || state.phase === "game-over");
  // 公開枚数は使った2枚分減る
  const board = getPublicBoard(state);
  assert.equal(board.rock + board.scissors + board.paper, 12 * 4 - 2);
}

{
  // 脱落者のカードが公開枚数から消える
  let state = createLimitedElement("duel");
  state.players[1]!.stars = 1;
  state.players[1]!.hand = { rock: 2, scissors: 2, paper: 2 };
  state.pairHandSnapshot = {
    0: { ...state.players[0]!.hand },
    1: { ...state.players[1]!.hand },
  };
  state = commitAndResolve(state, 0, "rock")!;
  state = commitAndResolve(state, 1, "scissors")!;
  assert.equal(state.phase, "game-over");
  assert.equal(handTotal(state.players[1]!.hand), 0);
  assert.deepEqual(getPublicBoard(state), {
    rock: state.players[0]!.hand.rock,
    scissors: state.players[0]!.hand.scissors,
    paper: state.players[0]!.hand.paper,
  });
}

{
  // CPU 弱は手札内、普通は期待値で勝つ手を選ぶ
  const state = createLimitedElement("duel");
  // 相手がチョキだけ → グーが最善
  state.players[1]!.hand = { rock: 0, scissors: 4, paper: 0 };
  state.pairHandSnapshot = {
    0: { ...state.players[0]!.hand },
    1: { ...state.players[1]!.hand },
  };
  const normal = chooseMove(state, 0, "normal");
  assert.equal(normal, "rock");

  const easy = chooseMove(state, 0, "easy");
  assert.ok(easy === "rock" || easy === "scissors" || easy === "paper");
}

{
  // 非法手
  const state = createLimitedElement("duel");
  state.players[0]!.hand = { rock: 0, scissors: 1, paper: 0 };
  assert.equal(canCommit(state, 0, "rock"), false);
  assert.equal(commitPlay(state, 0, "rock"), null);
}

{
  // テーブル終了：カード尽きたら順位
  const state: LimitedElementState = {
    ...createLimitedElement("table", { rng: () => 0 }),
    phase: "revealing",
    players: [
      { stars: 5, hand: { rock: 0, scissors: 0, paper: 0 }, eliminated: false },
      { stars: 3, hand: { rock: 0, scissors: 0, paper: 0 }, eliminated: false },
      { stars: 1, hand: { rock: 0, scissors: 0, paper: 0 }, eliminated: false },
      { stars: 0, hand: { rock: 0, scissors: 0, paper: 0 }, eliminated: true },
    ],
    activePair: { a: 0, b: 1 },
    commits: { 0: "rock", 1: "rock" },
    pendingPairs: [],
  };
  // revealing であいこ解決→カード尽き→終了
  // 手札0なので livingWithCards が空に近い。commits のカードは既に差し引き済み想定。
  const ended = applyReveal(state, { rng: () => 0 });
  assert.equal(ended.phase, "game-over");
  assert.ok(ended.result?.human);
  assert.equal(ended.result!.human!.survived, true);
  assert.equal(ended.result!.human!.rank, 1);
  assert.equal(ended.result!.standings?.[0]?.seat, 0);
}

console.log("limited-element tests passed");

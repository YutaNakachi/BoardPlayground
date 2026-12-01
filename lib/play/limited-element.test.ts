import assert from "node:assert/strict";
import {
  buildCpuView,
  chooseMove,
  type LimitedCpuView,
} from "./limited-element/ai";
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
// 伏せただけでは手札・公開枚数は減らない
assert.equal(afterP0!.players[0]!.hand.rock, 4);
assert.equal(afterP0!.selectingSeat, 1);
assert.equal(afterP0!.phase, "selecting");
assert.deepEqual(publicBoard(afterP0!.players), {
  rock: 8,
  scissors: 8,
  paper: 8,
});

const both = commitPlay(afterP0!, 1, "scissors");
assert.ok(both);
assert.equal(both!.phase, "revealing");
assert.equal(both!.commits[0], "rock");
assert.equal(both!.commits[1], "scissors");
assert.equal(both!.players[0]!.hand.rock, 4);
assert.equal(both!.players[1]!.hand.scissors, 4);

const resolved = applyReveal(both!);
assert.equal(resolved.phase, "selecting");
assert.equal(resolved.round, 2);
assert.equal(resolved.players[0]!.stars, 4);
assert.equal(resolved.players[1]!.stars, 2);
assert.equal(resolved.players[0]!.hand.rock, 3);
assert.equal(resolved.players[1]!.hand.scissors, 3);
assert.equal(resolved.lastReveal?.winner, 0);
assert.equal(resolved.lastReveal?.loser, 1);
assert.deepEqual(getPublicBoard(resolved), {
  rock: 7,
  scissors: 7,
  paper: 8,
});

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
    const kind0 = (["rock", "scissors", "paper"] as const).find(
      (k) => state.players[0]!.hand[k] > 0
    )!;
    const kind1 = (["rock", "scissors", "paper"] as const).find(
      (k) => state.players[1]!.hand[k] > 0
    )!;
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

  const pair = state.activePair!;
  state = commitAndResolve(state, pair.a, "rock", { rng })!;
  state = commitAndResolve(state, pair.b, "scissors", { rng })!;
  assert.ok(state.phase === "selecting" || state.phase === "game-over");
  const board = getPublicBoard(state);
  assert.equal(board.rock + board.scissors + board.paper, 12 * 4 - 2);
}

{
  // 脱落者のカードが公開枚数から消える
  let state = createLimitedElement("duel");
  state.players[1]!.stars = 1;
  state.players[1]!.hand = { rock: 2, scissors: 2, paper: 2 };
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
  // CPU：LimitedCpuView だけを受け取り、他人の手札キーを持たない
  const state = createLimitedElement("duel");
  state.players[1]!.hand = { rock: 0, scissors: 4, paper: 0 };
  const view = buildCpuView(state, 0);
  assert.ok(view);
  assert.deepEqual(Object.keys(view!).sort(), [
    "cardTotals",
    "mode",
    "myHand",
    "opponentSeat",
    "publicCounts",
    "selfSeat",
  ]);
  // 型・実行時ともに相手手札オブジェクトを持たない
  assert.equal(
    Object.prototype.hasOwnProperty.call(view, "opponentHand"),
    false
  );
  assert.equal(Object.prototype.hasOwnProperty.call(view, "players"), false);

  const normal = chooseMove(view!, "normal");
  assert.equal(normal, "rock");

  const easy = chooseMove(view!, "easy");
  assert.ok(easy === "rock" || easy === "scissors" || easy === "paper");
}

{
  // テーブルCPU：相手の種類別手札を読まず、公開情報からの推定だけ
  const state = createLimitedElement("table", { rng: () => 0 });
  const seat = state.selectingSeat!;
  const view = buildCpuView(state, seat)!;
  // 他人の hand を渡していないことを cardTotals の数値だけであることで担保
  assert.equal(typeof view.cardTotals[0], "number");
  assert.equal(view.myHand.rock + view.myHand.scissors + view.myHand.paper, 12);
  const move = chooseMove(view, "normal");
  assert.ok(move === "rock" || move === "scissors" || move === "paper");

  // chooseMove は LimitedCpuView 以外を要求しない（シグネチャ担保用の代入）
  const onlyView: LimitedCpuView = view;
  assert.ok(chooseMove(onlyView, "easy"));
}

{
  // 非法手
  const state = createLimitedElement("duel");
  state.players[0]!.hand = { rock: 0, scissors: 1, paper: 0 };
  assert.equal(canCommit(state, 0, "rock"), false);
  assert.equal(commitPlay(state, 0, "rock"), null);
}

{
  // テーブル終了：手札持ちが足りない／カード尽きたら残札を消して順位
  const state: LimitedElementState = {
    ...createLimitedElement("table", { rng: () => 0 }),
    phase: "revealing",
    players: [
      { stars: 5, hand: { rock: 1, scissors: 0, paper: 0 }, eliminated: false },
      { stars: 3, hand: { rock: 1, scissors: 0, paper: 0 }, eliminated: false },
      { stars: 1, hand: { rock: 0, scissors: 0, paper: 0 }, eliminated: false },
      { stars: 0, hand: { rock: 0, scissors: 0, paper: 0 }, eliminated: true },
    ],
    activePair: { a: 0, b: 1 },
    commits: { 0: "rock", 1: "rock" },
    pendingPairs: [],
  };
  const ended = applyReveal(state, { rng: () => 0 });
  assert.equal(ended.phase, "game-over");
  assert.ok(ended.result?.human);
  assert.equal(ended.result!.human!.survived, true);
  assert.equal(ended.result!.human!.rank, 1);
  assert.equal(ended.result!.standings?.[0]?.seat, 0);
  // 終了時に残札は場から消える
  assert.equal(
    ended.players.every((p) => handTotal(p.hand) === 0),
    true
  );
}

console.log("limited-element tests passed");

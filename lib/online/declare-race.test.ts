import assert from "node:assert/strict";
import { validateGameOptions } from "./game-options";
import {
  applyDeclareRaceOnlineMove,
  initialDeclareRaceOnline,
  projectDeclareRace,
  type DeclareRaceOnlineState,
  type DeclareRaceSecrets,
} from "./move-adapters/declare-race";
import { parseMoveRequest } from "./move-request";
import { createInitialState, turnSeatForState, type MovePayload } from "./moves";
import { resolveMaxPlayers } from "./player-count";
import { projectGameStateForSeat } from "./project-state";
import { canWatchGame } from "./room-invite";
import { isOnlineSecretGame } from "./secret-games";
import { isOnlineGame } from "./types";

assert.ok(isOnlineGame("declare-race") && isOnlineSecretGame("declare-race"));
assert.equal(canWatchGame("declare-race"), false);
assert.equal(resolveMaxPlayers("declare-race", {}), 2);
assert.deepEqual(validateGameOptions("declare-race", { firstPlayer: 1 }), { firstPlayer: 1 });
assert.equal(validateGameOptions("declare-race", { playerCount: 3 }), null);

// 後手は2マス目から
assert.deepEqual((createInitialState("declare-race") as DeclareRaceOnlineState).positions, [0, 2]);
const hostSecond = createInitialState("declare-race", { firstPlayer: 1 }) as DeclareRaceOnlineState;
assert.deepEqual(hostSecond.positions, [2, 0]);
assert.equal(hostSecond.current, 1);
assert.equal(turnSeatForState("declare-race", hostSecond), 1);

type Game = { state: DeclareRaceOnlineState; secrets: DeclareRaceSecrets };

// room_state と room_secrets を JSON で保存し直しても続行できること。
function save(next: Game | { error: string }): Game {
  if ("error" in next) throw new Error(next.error);
  return JSON.parse(JSON.stringify(next));
}
function play(game: Game, seat: number, move: MovePayload): Game {
  assert.ok(parseMoveRequest({ move, expectedVersion: 0 }), JSON.stringify(move));
  return save(applyDeclareRaceOnlineMove(game.state, game.secrets, seat, move));
}
function rejects(game: Game, seat: number, move: unknown) {
  const result = applyDeclareRaceOnlineMove(game.state, game.secrets, seat, move as MovePayload);
  assert.ok("error" in result, `accepted ${JSON.stringify(move)} from seat ${seat}`);
}
const view = (game: Game, seat: number): DeclareRaceOnlineState =>
  projectGameStateForSeat("declare-race", game.state, game.secrets, seat) as DeclareRaceOnlineState;
const declare = (card: number, declared: number): MovePayload => ({ type: "declare-race-declare", card, declared });
const believe: MovePayload = { type: "declare-race-judge", judgement: "believe" };
const doubt: MovePayload = { type: "declare-race-judge", judgement: "doubt" };
const next: MovePayload = { type: "declare-race-next" };

{
  const start = save(initialDeclareRaceOnline(0));
  assert.ok(!JSON.stringify(start.state).includes("hands"));
  assert.deepEqual(view(start, 0), { ...start.state, myHand: [1, 2, 3, 4, 5, 6] });
  assert.deepEqual(view(start, -1), start.state);

  // 宣言直後：相手の投影は伏せた札が何でも同じ（2で「5」でも6で「5」でも区別できない）
  const lie = play(start, 0, declare(2, 5));
  const honest = play(start, 0, declare(6, 5));
  assert.deepEqual(lie.state, honest.state);
  assert.deepEqual(view(lie, 1), view(honest, 1));
  assert.equal(view(lie, 1).myPendingCard, undefined);
  assert.equal(view(lie, 0).myPendingCard, 2);
  assert.equal(lie.state.pendingDeclared, 5);
  assert.equal(lie.state.current, 1);
  assert.deepEqual(view(lie, 1).myHand, [1, 2, 3, 4, 5, 6]);

  // 信じた後：札は伏せたまま。相手には最後まで見えない
  const believedLie = play(lie, 1, believe);
  const believedHonest = play(honest, 1, believe);
  assert.deepEqual(believedLie.state.positions, [5, 2]);
  assert.deepEqual(believedLie.state, believedHonest.state);
  assert.deepEqual(view(believedLie, 1), view(believedHonest, 1));
  assert.equal(believedLie.state.history[0]?.card, null);
  assert.equal(view(believedLie, 0).history[0]?.card, 2);
  assert.deepEqual(believedLie.state.handCounts, [5, 6]);
  assert.deepEqual(view(believedLie, 0).myHand, [1, 3, 4, 5, 6]);
  assert.deepEqual(view(believedHonest, 0).myHand, [1, 2, 3, 4, 5]);
  assert.equal(believedLie.state.step, "reveal");
  assert.equal(believedLie.state.current, 1);

  // フェーズ違い・手番違い
  rejects(believedLie, 0, next);
  rejects(believedLie, 1, declare(3, 3));
  rejects(believedLie, 1, believe);
  rejects(lie, 0, believe);
  rejects(lie, 1, declare(3, 3));
  rejects(lie, 1, next);
  rejects(start, 1, declare(3, 3));
  rejects(start, 2, declare(3, 3));
  rejects(start, 0, believe);

  let g = play(believedLie, 1, next);
  assert.equal(g.state.step, "declare");
  assert.equal(g.state.current, 1);
  g = play(g, 1, declare(6, 6));
  g = play(g, 0, believe);
  g = play(g, 0, next);

  // 不正入力：手札にない札、範囲外、型違い、知らない操作
  rejects(g, 0, declare(2, 3));
  rejects(g, 0, declare(0, 3));
  rejects(g, 0, declare(7, 3));
  rejects(g, 0, declare(2.5, 3));
  rejects(g, 0, declare(3, 0));
  rejects(g, 0, declare(3, 7));
  rejects(g, 0, declare(3, 1.5));
  rejects(g, 0, { type: "declare-race-declare", card: "3", declared: 3 });
  rejects(g, 0, { type: "declare-race-declare", card: 3 });
  rejects(g, 0, { type: "declare-race-judge", judgement: "maybe" });
  rejects(g, 0, { type: "jirai-hand", hand: "rock" });
  rejects(g, 0, null);
  assert.equal(parseMoveRequest({ move: { type: "declare-race-declare", card: "3", declared: 3 } }), null);
  assert.equal(parseMoveRequest({ move: { type: "declare-race-declare", card: 3 } }), null);
  assert.equal(parseMoveRequest({ move: { type: "declare-race-judge", judgement: "maybe" } }), null);
}

{
  // 疑う・うそ：宣言した人が2マス戻るが、0未満にはならない
  let g = save(initialDeclareRaceOnline(0));
  g = play(g, 0, declare(1, 6));
  g = play(g, 1, doubt);
  assert.deepEqual(g.state.positions, [0, 2]);
  assert.equal(g.state.history[0]?.outcome, "lie");
  assert.equal(view(g, 1).history[0]?.card, 1);
  g = play(g, 1, next);

  // 疑う・正直：宣言どおり進み、疑った人が2マス戻る（0未満にはならない）
  g = play(g, 1, declare(6, 6));
  assert.equal(view(g, 0).myPendingCard, undefined);
  g = play(g, 0, doubt);
  assert.deepEqual(g.state.positions, [0, 8]);
  assert.equal(g.state.history[1]?.outcome, "honest");
  assert.equal(view(g, 0).history[1]?.card, 6);
  g = play(g, 0, next);

  g = play(g, 0, declare(4, 3));
  g = play(g, 1, doubt);
  assert.deepEqual(g.state.positions, [3, 6]);
  g = play(g, 1, next);
  g = play(g, 1, declare(2, 4));
  g = play(g, 0, doubt);
  assert.deepEqual(g.state.positions, [3, 4]);
  assert.equal(g.state.history[3]?.outcome, "lie");
}

{
  // 手札が一巡しても、前巡の信じた札は相手に見えないまま
  let g = save(initialDeclareRaceOnline(0));
  for (let turn = 0; turn < 12; turn++) {
    const seat = turn % 2;
    const hand = view(g, seat).myHand;
    assert.ok(hand && hand.length > 0);
    g = play(g, seat, declare(hand[hand.length - 1]!, 1));
    g = play(g, 1 - seat, believe);
    g = play(g, 1 - seat, next);
  }
  assert.deepEqual(g.state.positions, [6, 8]);
  assert.deepEqual(g.state.handCounts, [6, 6]);
  assert.deepEqual(g.state.cycles, [1, 1]);
  for (const seat of [0, 1]) {
    assert.deepEqual(view(g, seat).myHand, [1, 2, 3, 4, 5, 6]);
    const own = view(g, seat).history.filter((p) => p.player === seat);
    const theirs = view(g, 1 - seat).history.filter((p) => p.player === seat);
    assert.ok(own.every((p) => p.cycle === 0));
    assert.deepEqual(own.map((p) => p.card), [6, 5, 4, 3, 2, 1]);
    assert.deepEqual(theirs.map((p) => p.card), [null, null, null, null, null, null]);
  }
  assert.ok(g.state.history.every((p) => p.card === null));
}

{
  // 30マス到達で決着。信じた札は終局時に公開（ローカル版と同じ）
  let g = save(initialDeclareRaceOnline(0));
  for (let turn = 0; turn < 8; turn++) {
    const seat = turn % 2;
    const hand = view(g, seat).myHand;
    assert.ok(hand && hand.length > 0);
    g = play(g, seat, declare(hand[0]!, 6));
    g = play(g, 1 - seat, believe);
    assert.equal(g.state.history[turn]?.card, null);
    g = play(g, 1 - seat, next);
  }
  assert.deepEqual(g.state.positions, [30 - 6, 26]);
  g = play(g, 0, declare(5, 6));
  g = play(g, 1, believe);
  assert.equal(g.state.phase, "game-over");
  assert.equal(g.state.step, "over");
  assert.equal(g.state.winner, 0);
  assert.equal(g.state.current, null);
  assert.equal(turnSeatForState("declare-race", g.state), null);
  assert.deepEqual(g.state.positions, [30, 26]);
  assert.ok(g.state.history.every((p) => p.card !== null));
  assert.deepEqual(g.state.history.slice(0, 2).map((p) => p.card), [1, 1]);
  rejects(g, 1, next);
  rejects(g, 1, declare(2, 2));
  // 終局後に room_secrets を消しても表示できる
  assert.deepEqual(projectDeclareRace(g.state, null, 0), g.state);
}

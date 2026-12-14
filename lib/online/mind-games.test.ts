import assert from "node:assert/strict";
import { validateGameOptions } from "./game-options";
import { applyMonkMemoryOnlineMove, initialMonkMemoryOnline } from "./move-adapters/monk-memory";
import {
  acceptNumberReadVersion, applyNumberReadOnlineMove, initialNumberReadOnline, projectNumberRead,
} from "./move-adapters/number-read";
import { parseMoveRequest } from "./move-request";
import type { MovePayload } from "./move-types";
import { resolveMaxPlayers } from "./player-count";
import { projectGameStateForSeat } from "./project-state";
import { canWatchGame } from "./room-invite";
import { isOnlineSecretGame } from "./secret-games";
import { isOnlineGame } from "./types";

for (const slug of ["monk-memory", "number-read"]) {
  assert.ok(isOnlineGame(slug) && isOnlineSecretGame(slug));
  assert.equal(canWatchGame(slug), false);
}

// room_state と room_secrets を JSON で保存し直しても続行できること。
function save<T extends { state: unknown; secrets: unknown }>(next: T | { error: string }): T {
  if ("error" in next) throw new Error(next.error);
  return JSON.parse(JSON.stringify(next));
}

{
  let { state, secrets } = initialMonkMemoryOnline(1);
  const flip = (index: number, call = false): MovePayload => ({ type: "monk-reveal", index, call });
  const ok: MovePayload = { type: "monk-advance" };
  const apply = (seat: number, move: MovePayload) => applyMonkMemoryOnlineMove(state, secrets, seat, move);
  function sendMonk(seat: number, move: MovePayload) {
    assert.ok(parseMoveRequest({ move }));
    ({ state, secrets } = save(apply(seat, move)));
  }
  function confirm() {
    const before = state.cards;
    sendMonk(0, ok);
    assert.deepEqual(state.cards, before);
    assert.ok("error" in apply(0, ok));
    sendMonk(1, ok);
  }

  assert.deepEqual(state.cards, Array(20).fill("hidden"));
  for (const seat of [0, 1, -1]) {
    assert.deepEqual(projectGameStateForSeat("monk-memory", state, secrets, seat), state);
  }
  const monk = secrets.cards.indexOf("坊主");
  const pine = secrets.cards.indexOf("松");
  assert.ok("error" in apply(0, flip(pine)));
  assert.ok("error" in apply(1, flip(20)));
  assert.ok("error" in apply(1, ok));
  sendMonk(1, flip(monk, true));
  assert.equal(state.cards[monk], "坊主");
  assert.deepEqual(state.scores, [0, 3]);
  assert.ok("error" in apply(1, flip(pine)));
  confirm();
  assert.equal(state.cards[monk], null);
  assert.ok("error" in apply(1, flip(monk)));
  sendMonk(1, flip(pine, true));
  assert.equal(state.cards[pine], "松");
  assert.deepEqual(state.scores, [2, 3]);
  confirm();
  assert.equal(state.cards[pine], "hidden");
  sendMonk(0, flip(pine));
  assert.ok("error" in apply(0, flip(pine)));
  const secondMonk = secrets.cards.indexOf("坊主");
  assert.ok("error" in apply(0, flip(secondMonk, true)));
  sendMonk(0, flip(secondMonk));
  confirm();
  assert.equal(state.cards[pine], "hidden");
  assert.equal(state.pot, 1);
  assert.ok("error" in apply(1, flip(pine, true))); // 宣言は使い切った
  for (const crest of ["松", "竹", "梅", "月", "雪", "鶴", "桜", "藤"] as const) {
    sendMonk(1, flip(secrets.cards.indexOf(crest)));
    sendMonk(1, flip(secrets.cards.lastIndexOf(crest)));
    confirm();
  }
  assert.equal(state.phase, "game-over");
  assert.deepEqual(state.scores, [1, 22]);
  assert.equal(state.pot, 0);
  assert.ok("error" in apply(1, flip(secrets.cards.indexOf("坊主"))));
}

for (const playerCount of [2, 3, 4, 5]) {
  assert.equal(resolveMaxPlayers("number-read", { playerCount }), playerCount);
  const { state, secrets } = initialNumberReadOnline(playerCount, false);
  assert.equal(state.seats.filter(p => p.cpu).length, 5 - playerCount);
  assert.ok(state.seats.every(p => p.vote === undefined));
  assert.ok("error" in applyNumberReadOnlineMove(state, secrets, playerCount,
    { type: "number-read", action: { kind: "vote", value: 10 } }));
}
for (const options of [{ playerCount: 1 }, { playerCount: 6 }, { playerCount: 3, finalOnly: true }]) {
  assert.equal(validateGameOptions("number-read", options), null);
}

type Action = Extract<MovePayload, { type: "number-read" }>["action"];
const vote = (value: number): Action => ({ kind: "vote", value });
const advance: Action = { kind: "advance" };
let { state, secrets } = initialNumberReadOnline(5, false);
const view = (seat: number): typeof state => projectNumberRead(state, secrets, seat);
function play(seat: number, action: Action) {
  const parsed = parseMoveRequest({ move: { type: "number-read", action } });
  assert.ok(parsed);
  return applyNumberReadOnlineMove(state, secrets, seat, parsed.move);
}
function send(seat: number, action: Action) {
  ({ state, secrets } = save(play(seat, action)));
}
for (const invalid of [vote(-1), vote(101), vote(1.5), advance]) {
  assert.ok("error" in play(1, invalid));
}
// 公開札にかかわらず100の3人が同時に脱落し、元の席番号2と4が残る。
for (let round = 1; round <= 2; round++) {
  const alternate = save(play(4, vote(99)));
  send(4, vote(15));
  assert.equal(state.submissions, 1);
  assert.ok(acceptNumberReadVersion(10, 11, state));
  assert.ok(!acceptNumberReadVersion(9, 11, state));
  assert.ok(!acceptNumberReadVersion(12, 11, state));
  assert.deepEqual(state, alternate.state);
  assert.deepEqual(view(0), projectNumberRead(alternate.state, alternate.secrets, 0));
  assert.ok("error" in play(4, vote(99)));
  for (const id of [3, 1, 2, 0]) send(id, vote(id === 2 ? 5 : 100));
  assert.equal(state.submissions, 0);
  assert.ok(!acceptNumberReadVersion(14, 15, state));
  assert.equal(state.result?.rows.find(p => p.id === 4)?.vote, 15);
  assert.equal(state.result?.rows.find(p => p.id === 0)?.life, 2 - round);
  send(2, advance);
  assert.ok("error" in play(2, advance));
  if (round === 1) for (const id of [1, 0, 3]) send(id, advance);
  send(4, advance);
}
assert.equal(state.final, true);
assert.equal(state.redraw, 4);
assert.ok("error" in play(2, { kind: "redraw", index: 0 }));
assert.ok("error" in play(4, { kind: "redraw", index: 2 }));
send(4, { kind: "redraw", index: 1 });
assert.ok("error" in play(4, { kind: "redraw", index: 0 }));
assert.deepEqual(state.seats.map(p => p.id), [2, 4]);
assert.ok("error" in play(0, advance));

function low(id: number, lie = false): Action {
  const hand = view(id).seats.find(p => p.id === id)?.hand;
  assert.ok(hand && hand.length === 2);
  return { kind: "card", value: hand[0], lie };
}

assert.ok(state.seats.every(p => !p.hand));
assert.ok(!view(2).seats.find(p => p.id === 4)?.hand);
assert.ok("error" in play(2, vote(30)));
assert.ok("error" in play(2, { kind: "card", value: 50, lie: false }));
const honest = save(play(4, low(4)));
send(4, low(4, true));
assert.deepEqual(state.claims, {});
// 片方だけ宣言しても、宣言内容やブラフの消費は相手に見えない。
assert.deepEqual(state, honest.state);
assert.deepEqual(view(2), projectNumberRead(honest.state, honest.secrets, 2));
assert.ok("error" in play(4, vote(30)));
send(2, low(2));
assert.deepEqual(state.claims, { 2: false, 4: true });
assert.deepEqual(view(2), projectGameStateForSeat("number-read", state, secrets, 2));
assert.ok(!view(2).seats.find(p => p.id === 4)?.card);
assert.ok(view(2).seats.find(p => p.id === 4)?.bluff);
send(2, vote(30));
assert.ok(view(4).seats.every(p => p.vote === undefined));
send(4, vote(30));
assert.equal(state.result?.rows.find(p => p.id === 4)?.bluff, false);
assert.ok(state.result?.rows.every(p => p.wins === 0));
for (let i = 0; i < 2; i++) {
  send(2, advance);
  send(4, advance);
  assert.ok("error" in play(4, low(4, true)));
  send(2, low(2));
  send(4, low(4));
  send(4, vote(100));
  send(2, vote(0));
}
assert.equal(state.phase, "game-over");
assert.deepEqual(state.result?.winners, [2]);
assert.deepEqual(JSON.parse(JSON.stringify(projectNumberRead(state, null, 2))), state);
assert.ok("error" in play(2, advance));

// 決勝だけで同距離が5回続けば引き分け。
({ state, secrets } = initialNumberReadOnline(2, true));
for (let round = 1; round <= 5; round++) {
  assert.equal(state.round, round);
  send(1, low(1));
  send(0, low(0));
  send(0, vote(50));
  send(1, vote(50));
  if (round < 5) {
    send(0, advance);
    send(1, advance);
  }
}
assert.equal(state.phase, "game-over");
assert.deepEqual(state.result?.winners, [0, 1]);

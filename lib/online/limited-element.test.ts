import assert from "node:assert/strict";
import { parseMoveRequest } from "./move-request";
import { validateGameOptions } from "./game-options";
import { applyLimitedElementOnlineMove, initialLimitedElementOnline } from "./move-adapters/limited-element";
import { createInitialState, type MovePayload } from "./moves";
import { resolveMaxPlayers } from "./player-count";
import { projectGameStateForSeat } from "./project-state";
import { canWatchGame } from "./room-invite";
import type { ElementKind } from "@/lib/play/limited-element/types";

let { state, secrets } = initialLimitedElementOnline();
const card = (kind: ElementKind): MovePayload => ({ type: "limited-element-commit", kind });
const project = (seat: number) => projectGameStateForSeat("limited-element", state, secrets, seat);
function move(seat: number, kind: ElementKind) {
  const parsed = parseMoveRequest({ move: card(kind), expectedVersion: 0 });
  assert.ok(parsed);
  const next = applyLimitedElementOnlineMove(state, secrets, seat, parsed.move);
  if ("error" in next) throw new Error(next.error);
  ({ state, secrets } = next);
}

assert.deepEqual(createInitialState("limited-element"), state);
assert.equal(resolveMaxPlayers("limited-element", {}), 2);
assert.equal(validateGameOptions("limited-element", { playerCount: 4 }), null);
assert.equal(canWatchGame("limited-element"), false);
assert.deepEqual(state.totals, { rock: 8, scissors: 8, paper: 8 });
assert.deepEqual(state.players, [{ stars: 3, eliminated: false }, { stars: 3, eliminated: false }]);
assert.ok("error" in applyLimitedElementOnlineMove(state, secrets, 2, card("rock")));
assert.ok("error" in applyLimitedElementOnlineMove(state, secrets, 0, { type: "place", index: 0 }));
assert.ok("error" in applyLimitedElementOnlineMove(state, secrets, 0, card("invalid" as ElementKind)));

const firstHands = structuredClone(secrets.hands);
const firstTotals = structuredClone(state.totals);
move(1, "scissors");
assert.deepEqual(state.committedReady, [false, true]);
assert.deepEqual(secrets.hands, firstHands);
assert.deepEqual(state.totals, firstTotals);
assert.deepEqual(project(0), { ...state, myHand: firstHands[0] });
assert.deepEqual(project(1), { ...state, myHand: firstHands[1] });
assert.deepEqual(project(-1), state);
assert.equal(state.lastReveal, null);
assert.ok(!("commits" in state));
assert.ok(!("commits" in project(0)));
assert.ok(!("commits" in project(-1)));
assert.ok(state.players.every((player) => !("hand" in player)));
assert.ok("error" in applyLimitedElementOnlineMove(state, secrets, 1, card("paper")));

move(0, "rock");
assert.deepEqual(state.lastReveal, { pair: { a: 0, b: 1 }, plays: ["rock", "scissors"], winner: 0, loser: 1 });
assert.deepEqual(state.players.map((player) => player.stars), [4, 2]);
assert.deepEqual(state.totals, { rock: 7, scissors: 7, paper: 8 });
assert.deepEqual(project(0), { ...state, myHand: { rock: 3, scissors: 4, paper: 4 } });
assert.deepEqual(project(1), { ...state, myHand: { rock: 4, scissors: 3, paper: 4 } });
assert.deepEqual(project(-1), state);
const previousReveal = state.lastReveal;
move(0, "paper");
assert.deepEqual(state.lastReveal, previousReveal);
assert.deepEqual(project(1), { ...state, myHand: { rock: 4, scissors: 3, paper: 4 } });
move(1, "rock");
move(0, "rock");
move(1, "scissors");
assert.equal(state.phase, "game-over");
assert.deepEqual(state.result, { winners: [0], draw: false });
assert.deepEqual(project(-1), state);
assert.ok("error" in applyLimitedElementOnlineMove(state, secrets, 0, card("rock")));

({ state, secrets } = initialLimitedElementOnline());
for (let i = 0; i < 4; i++) {
  move(0, "rock");
  move(1, "rock");
}
assert.ok("error" in applyLimitedElementOnlineMove(state, secrets, 0, card("rock")));
for (const kind of ["scissors", "paper"] as const) {
  for (let i = 0; i < 4; i++) {
    move(1, kind);
    move(0, kind);
  }
}
assert.deepEqual(state.result, { winners: [], draw: true });

import assert from "node:assert/strict";
import { applyHasamiShogiMove, hasamiShogiMoves, initialHasamiShogi, type HasamiShogiState } from "./hasami-shogi";

function position(own: number[], enemy: number[]): HasamiShogiState {
  const state = initialHasamiShogi();
  state.board.fill(null);
  for (const index of own) state.board[index] = 0;
  for (const index of enemy) state.board[index] = 1;
  return state;
}

const opening = initialHasamiShogi();
assert.deepEqual(opening.board.slice(0, 9), Array(9).fill(1));
assert.deepEqual(opening.board.slice(-9), Array(9).fill(0));
assert.equal(hasamiShogiMoves(opening).length, 63);
assert.equal(applyHasamiShogiMove(opening, { from: 72, to: 0 }), opening);
assert.equal(applyHasamiShogiMove(opening, { from: 72, to: 64 }), opening);
assert.equal(applyHasamiShogiMove(opening, { from: 0, to: 9 }), opening);

const sandwich = position([67, 36, 42], [37, 38, 39, 41, 8]);
const taken = applyHasamiShogiMove(sandwich, { from: 67, to: 40 });
assert.deepEqual(taken.captured, [4, 0]);
assert.equal(taken.current, 1);
assert.equal(taken.result, null);
for (const index of [37, 38, 39, 41]) assert.equal(taken.board[index], null);
assert.equal(sandwich.board[37], 1);

const corner = position([9, 3], [0, 8]);
corner.captured = [6, 2];
const won = applyHasamiShogiMove(corner, { from: 3, to: 1 });
assert.equal(won.board[0], null);
assert.deepEqual(won.captured, [7, 2]);
assert.deepEqual(won.result, { winner: 0, reason: "capture-lead" });
assert.equal(hasamiShogiMoves(won).length, 0);

const self = position([67], [39, 41]);
const entered = applyHasamiShogiMove(self, { from: 67, to: 40 });
assert.equal(entered.board[40], 0);
assert.deepEqual(entered.captured, [0, 0]);

const blocked = position([9, 3], [0]);
assert.deepEqual(applyHasamiShogiMove(blocked, { from: 3, to: 1 }).result, {
  winner: 0, reason: "blocked",
});

for (const [captured, winner] of [
  [[2, 2], null], [[3, 2], 0], [[2, 3], 1],
] as const) {
  const state = { ...opening, ply: 299, captured: [...captured] as [number, number] };
  const next = applyHasamiShogiMove(state, { from: 72, to: 63 });
  assert.equal(next.ply, 300);
  assert.deepEqual(next.result, { winner, reason: "limit" });
}

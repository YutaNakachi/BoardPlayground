import assert from "node:assert/strict";
import { applyBrandubhMove, brandubhMoves, initialBrandubh, type BrandubhState, type Player } from "./brandubh";

function position(attackers: number[], guards: number[], king: number, current: Player = 0): BrandubhState {
  const state = initialBrandubh();
  state.current = current;
  state.board.fill(null);
  for (const index of attackers) state.board[index] = { player: 0 };
  for (const index of guards) state.board[index] = { player: 1 };
  state.board[king] = { player: 1, king: true };
  return state;
}

const opening = initialBrandubh();
assert.equal(opening.current, 0);
assert.deepEqual(opening.board.flatMap((p, i) => p?.player === 0 ? [i] : []), [3, 10, 21, 22, 26, 27, 38, 45]);
assert.deepEqual(opening.board.flatMap((p, i) => p?.player === 1 ? [i] : []), [17, 23, 24, 25, 31]);
assert.deepEqual(opening.board[24], { player: 1, king: true });
assert.equal(applyBrandubhMove(opening, { from: 3, to: 17 }), opening);

const restrictions = position([2, 21], [], 8);
for (const move of [{ from: 2, to: 0 }, { from: 21, to: 24 }, { from: 21, to: 25 }, { from: 21, to: 15 }]) {
  assert.equal(applyBrandubhMove(restrictions, move), restrictions);
}
const kingPath = position([2], [], 22, 1);
assert(brandubhMoves(kingPath, 22).some(({ to }) => to === 24));
assert(brandubhMoves(kingPath, 22).some(({ to }) => to === 25));

const regular = position([3, 14, 37], [15, 17], 31);
const taken = applyBrandubhMove(regular, { from: 37, to: 16 });
assert.equal(taken.board[15], null);
assert.notEqual(taken.board[17], null);
assert.notEqual(regular.board[15], null);

const multiple = applyBrandubhMove(position([14, 18, 37], [15, 17], 31), { from: 37, to: 16 });
assert.equal(multiple.board[15], null);
assert.equal(multiple.board[17], null);

for (const current of [0, 1] as const) {
  const corners = position(current === 0 ? [9] : [1], current === 1 ? [9] : [1], 31, current);
  assert.equal(applyBrandubhMove(corners, { from: 9, to: 2 }).board[1], null);
  const throne = position(current === 0 ? [15] : [23], current === 1 ? [15] : [23], 31, current);
  assert.equal(applyBrandubhMove(throne, { from: 15, to: 22 }).board[23], null);
}
const occupiedThrone = position([15], [23], 24);
assert.notEqual(applyBrandubhMove(occupiedThrone, { from: 15, to: 22 }).board[23], null);

const entered = applyBrandubhMove(position([15, 17], [9], 24, 1), { from: 9, to: 16 });
assert.deepEqual(entered.board[16], { player: 1 });

for (const [attackers, king, from, to] of [
  [[10, 23, 25, 31], 24, 10, 17],
  [[3, 16, 18], 17, 3, 10],
  [[7, 16], 15, 7, 14],
] as const) {
  const next = applyBrandubhMove(position([...attackers], [], king), { from, to });
  assert.equal(next.board[king], null);
  assert.deepEqual(next.result, { winner: 0, reason: "king-captured" });
  assert.equal(brandubhMoves(next).length, 0);
}
const partial = applyBrandubhMove(position([10, 31], [], 24), { from: 10, to: 17 });
assert.equal(partial.result, null);
const cornerKing = applyBrandubhMove(position([9], [], 1), { from: 9, to: 2 });
assert.equal(cornerKing.result, null);

const escaped = applyBrandubhMove({ ...position([3], [], 7, 1), ply: 199 }, { from: 7, to: 0 });
assert.deepEqual(escaped.result, { winner: 1, reason: "escape" });
const blocked = applyBrandubhMove(position([1], [2, 15], 24, 1), { from: 15, to: 8 });
assert.deepEqual(blocked.result, { winner: 1, reason: "blocked" });

const timed = applyBrandubhMove({ ...opening, ply: 199 }, { from: 3, to: 2 });
assert.equal(timed.ply, 200);
assert.deepEqual(timed.result, { winner: null, reason: "limit" });

import assert from "node:assert/strict";
import { applyFoxHoundsMove, foxHoundsMoves, foxHoundsWinner, initialFoxHounds, type FoxHoundsState, type Player } from "../fox-hounds";
import type { CpuDifficulty } from "../cpu/types";
import { chooseFoxHoundsMove, solveFoxHounds } from "./fox-hounds";

const play = (state: FoxHoundsState, from: number, to: number) => {
  const next = applyFoxHoundsMove(state, from, to);
  assert.ok(next, `${from}-${to} は指せない`);
  return next;
};

// 最善なら猟犬の勝ち。両者合わせて23手以内
assert.equal(solveFoxHounds(initialFoxHounds()).winner, 0);
assert.equal(solveFoxHounds(initialFoxHounds()).plies, 23);

// 「強」の猟犬は、ウサギがどう逃げても勝つ
const checked = new Set<string>();
function houndsAlwaysWin(state: FoxHoundsState) {
  const key = JSON.stringify(state);
  if (checked.has(key)) return;
  checked.add(key);
  const ended = foxHoundsWinner(state, state.current);
  if (ended) return assert.equal(ended.reason, "hare-trapped");
  if (state.current === 0) {
    const move = chooseFoxHoundsMove(state, "hard", 0)!;
    return houndsAlwaysWin(play(state, move.from, move.to));
  }
  for (const move of foxHoundsMoves(state, 1)) houndsAlwaysWin(play(state, move.from, move.to));
}
houndsAlwaysWin(initialFoxHounds());

// 「強」のウサギは、猟犬が間違えて勝てる局面になったら逃さない
for (const key of checked) {
  const state = JSON.parse(key) as FoxHoundsState;
  if (state.current !== 0) continue;
  for (const move of foxHoundsMoves(state, 0)) {
    const after = play(state, move.from, move.to);
    if (solveFoxHounds(after).winner !== 1 || foxHoundsWinner(after, 1)) continue;
    const reply = chooseFoxHoundsMove(after, "hard", 1)!;
    assert.equal(solveFoxHounds(play(after, reply.from, reply.to)).winner, 1);
  }
}

// どの強さでも、次の1手で勝てるときは必ず勝つ
const board = (hounds: number[], hare: number, current: Player): FoxHoundsState => ({
  board: Array.from({ length: 11 }, (_, i) => (hounds.includes(i) ? 0 : i === hare ? 1 : null)),
  current,
  stallTurns: 0,
});
for (const difficulty of ["easy", "normal", "hard"] as CpuDifficulty[]) {
  for (let i = 0; i < 30; i++) {
    for (const state of [board([5, 7, 9], 10, 0), board([1, 5, 8], 4, 0), board([0, 1, 7], 5, 1)]) {
      const move = chooseFoxHoundsMove(state, difficulty, state.current)!;
      const after = play(state, move.from, move.to);
      assert.equal(foxHoundsWinner(after, after.current)?.winner, state.current, difficulty);
    }
  }
}

// 記事（fox-hounds-strategy）の手順と、「勝てる手はこれだけ」と書いた局面
const winningMoves = (hounds: number[], hare: number) => {
  const state = board(hounds, hare, 0);
  return foxHoundsMoves(state, 0)
    .filter(({ from, to }) => solveFoxHounds(play(state, from, to)).winner === 0)
    .map(({ from, to }) => `${from}-${to}`);
};
assert.equal(foxHoundsMoves(initialFoxHounds(), 0).every(({ from, to }) => solveFoxHounds(play(initialFoxHounds(), from, to)).winner === 0), true);
assert.deepEqual(winningMoves([1, 2, 3], 8), ["2-5"]);
assert.deepEqual(winningMoves([1, 2, 3], 7), ["1-5", "3-5"]);
assert.ok(winningMoves([1, 3, 5], 10).includes("5-8"));
assert.deepEqual(winningMoves([1, 3, 8], 7), ["3-5"]);
assert.deepEqual(winningMoves([1, 5, 8], 10), ["1-2"]);
const line = [[0, 2], [10, 8], [2, 5], [8, 10], [5, 8], [10, 7], [3, 5], [7, 4], [8, 7]].reduce(
  (state, [from, to]) => play(state, from, to),
  initialFoxHounds(),
);
assert.equal(foxHoundsWinner(line, 1)?.reason, "hare-trapped");
for (const hounds of [[1, 3, 5], [1, 5, 9], [5, 7, 9]]) {
  assert.equal(solveFoxHounds(board(hounds, 8, 1)).winner, 0);
  assert.equal(solveFoxHounds(board(hounds, 8, 0)).winner, 1);
}
const slip = board([1, 2, 5], 8, 1);
for (const to of [7, 9]) assert.equal(solveFoxHounds(play(slip, 8, to)).winner, 1);

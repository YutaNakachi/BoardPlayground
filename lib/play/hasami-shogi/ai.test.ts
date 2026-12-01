import assert from "node:assert/strict";
import { applyHasamiShogiMove, hasamiShogiMoves, initialHasamiShogi } from "../hasami-shogi";
import { chooseMove } from "./ai";

const opening = initialHasamiShogi();
const winning = initialHasamiShogi();
winning.board.fill(null);
for (const index of [9, 3]) winning.board[index] = 0;
for (const index of [0, 8]) winning.board[index] = 1;
winning.captured = [4, 0];

for (const difficulty of ["easy", "normal"] as const) {
  const first = chooseMove(opening, difficulty);
  assert(first);
  assert(hasamiShogiMoves(opening).some(({ from, to }) => from === first.from && to === first.to));
  const reply = applyHasamiShogiMove(opening, first);
  assert.equal(reply.current, 1);
  assert(chooseMove(reply, difficulty));

  const move = chooseMove(winning, difficulty);
  assert(move);
  const finished = applyHasamiShogiMove(winning, move);
  assert.deepEqual(finished.result, { winner: 0, reason: "capture-lead" });
  assert.equal(chooseMove(finished, difficulty), null);
}

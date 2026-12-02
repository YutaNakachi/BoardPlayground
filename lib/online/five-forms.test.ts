import { applyMove, createInitialState } from "./moves";
import type { FiveFormsOnlineState } from "./move-types";
import { fiveFormsMoves } from "@/lib/play/five-forms";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const opening = createInitialState("five-forms") as FiveFormsOnlineState;
assert(opening.phase === "playing", "初期は playing");
assert(opening.current === 0, "先手は席0");
assert(opening.starter === 0, "開始側は下側");
assert(opening.hands[0].length === 2, "先手手札2");
assert(opening.hands[1].length === 2, "後手手札2");
assert(typeof opening.shared === "string", "場札あり");
assert(opening.result === null, "未決着");

const wrongSeat = applyMove("five-forms", opening, 1, {
  type: "five-forms",
  move: { type: "pass", cardIndex: 0 },
});
assert("error" in wrongSeat && wrongSeat.error === "Not your turn", "手番違い拒否");

const badType = applyMove("five-forms", opening, 0, { type: "place", index: 0 });
assert("error" in badType, "不正な move type を拒否");

const { phase: _p, ...core } = opening;
const legal = fiveFormsMoves(core);
assert(legal.length > 0, "合法手がある");
const first = legal[0]!;
const applied = applyMove("five-forms", opening, 0, {
  type: "five-forms",
  move: first,
});
assert(!("error" in applied), "正しい手を適用");
if ("error" in applied) throw new Error("unreachable");
const next = applied.state as FiveFormsOnlineState;
assert(next.ply === 1, "手数が進む");
assert(next.current === 1, "手番交代");
assert(applied.currentPlayer === 1, "currentPlayer 交代");

const illegal = applyMove("five-forms", opening, 0, {
  type: "five-forms",
  move: { type: "play", cardIndex: 0, from: 0, to: 1 },
});
assert("error" in illegal, "非法手を拒否");

// 決着まで合法手を進める（上限手 or 勝敗）
let state = createInitialState("five-forms") as FiveFormsOnlineState;
let guard = 0;
while (state.phase === "playing" && guard < 250) {
  const { phase: _ph, ...c } = state;
  const moves = fiveFormsMoves(c);
  assert(moves.length > 0, "着手可能な局面");
  const seat = state.current;
  const result = applyMove("five-forms", state, seat, {
    type: "five-forms",
    move: moves[0]!,
  });
  assert(!("error" in result), `進行失敗 ply=${state.ply}`);
  if ("error" in result) throw new Error("unreachable");
  state = result.state as FiveFormsOnlineState;
  guard++;
}
assert(state.phase === "game-over", "最終的に決着");
assert(state.result !== null, "result あり");

console.log("five-forms.test.ts: ok");

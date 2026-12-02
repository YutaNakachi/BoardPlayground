import { fiveFormsMoves } from "@/lib/play/five-forms";
import {
  roleForFiveFormsSeat,
  seatForFiveFormsRole,
} from "./move-adapters/five-forms";
import { applyMove, createInitialState, turnSeatForState } from "./moves";
import type { FiveFormsOnlineState } from "./move-types";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const opening = createInitialState("five-forms") as FiveFormsOnlineState;
assert(opening.phase === "playing", "初期は playing");
assert(opening.current === 0, "盤の先手は player 0");
assert(opening.starterSeat === 0 || opening.starterSeat === 1, "starterSeat");
assert(opening.starter === 0, "開始側は下側");
assert(opening.hands[0].length === 2, "先手手札2");
assert(opening.hands[1].length === 2, "後手手札2");
assert(typeof opening.shared === "string", "場札あり");
assert(opening.result === null, "未決着");

const turnSeat = turnSeatForState("five-forms", opening);
assert(turnSeat === opening.starterSeat, "開始時の手番席は starterSeat");

const otherSeat = opening.starterSeat === 0 ? 1 : 0;
const wrongSeat = applyMove("five-forms", opening, otherSeat, {
  type: "five-forms",
  move: { type: "pass", cardIndex: 0 },
});
assert("error" in wrongSeat && wrongSeat.error === "Not your turn", "手番違い拒否");

const badType = applyMove("five-forms", opening, opening.starterSeat, {
  type: "place",
  index: 0,
});
assert("error" in badType, "不正な move type を拒否");

const { phase: _p, starterSeat, ...core } = opening;
const legal = fiveFormsMoves(core);
assert(legal.length > 0, "合法手がある");
const first = legal[0]!;
const seat0 = seatForFiveFormsRole(0, starterSeat);
const applied = applyMove("five-forms", opening, seat0, {
  type: "five-forms",
  move: first,
});
assert(!("error" in applied), "正しい手を適用");
if ("error" in applied) throw new Error("unreachable");
const next = applied.state as FiveFormsOnlineState;
assert(next.ply === 1, "手数が進む");
assert(next.current === 1, "手番交代");
assert(
  applied.currentPlayer === seatForFiveFormsRole(1, starterSeat),
  "currentPlayer は後手席"
);

const illegal = applyMove("five-forms", opening, seat0, {
  type: "five-forms",
  move: { type: "play", cardIndex: 0, from: 0, to: 1 },
});
assert("error" in illegal, "非法手を拒否");

assert(roleForFiveFormsSeat(starterSeat, starterSeat) === 0, "先手席→role0");
assert(roleForFiveFormsSeat(otherSeat, starterSeat) === 1, "後手席→role1");

// 決着まで合法手を進める（上限手 or 勝敗）
let state = createInitialState("five-forms") as FiveFormsOnlineState;
let guard = 0;
while (state.phase === "playing" && guard < 250) {
  const { phase: _ph, starterSeat: seat, ...c } = state;
  const moves = fiveFormsMoves(c);
  assert(moves.length > 0, "着手可能な局面");
  const seatIndex = seatForFiveFormsRole(state.current, seat);
  const result = applyMove("five-forms", state, seatIndex, {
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

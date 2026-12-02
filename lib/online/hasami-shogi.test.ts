import { hasamiShogiMoves } from "@/lib/play/hasami-shogi";
import { applyMove, createInitialState } from "./moves";
import type { HasamiShogiOnlineState } from "./move-types";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const opening = createInitialState("hasami-shogi") as HasamiShogiOnlineState;
assert(opening.phase === "playing", "初期は playing");
assert(opening.current === 0, "先手は席0");
assert(opening.result === null, "未決着");

const withFirst = createInitialState("hasami-shogi", {
  firstPlayer: 1,
}) as HasamiShogiOnlineState;
assert(withFirst.current === 1, "firstPlayer=1");

const wrongSeat = applyMove("hasami-shogi", opening, 1, {
  type: "hasami-shogi",
  from: 72,
  to: 63,
});
assert("error" in wrongSeat && wrongSeat.error === "Not your turn", "手番違い");

const { phase: _p, ...core } = opening;
const legal = hasamiShogiMoves(core);
assert(legal.length > 0, "合法手あり");
const first = legal[0]!;
const applied = applyMove("hasami-shogi", opening, 0, {
  type: "hasami-shogi",
  from: first.from,
  to: first.to,
});
assert(!("error" in applied), "正しい手");
if ("error" in applied) throw new Error("unreachable");
const next = applied.state as HasamiShogiOnlineState;
assert(next.current === 1, "手番交代");
assert(next.ply === 1, "手数");

const illegal = applyMove("hasami-shogi", opening, 0, {
  type: "hasami-shogi",
  from: 72,
  to: 0,
});
assert("error" in illegal, "非法手拒否");

let state = createInitialState("hasami-shogi") as HasamiShogiOnlineState;
let guard = 0;
while (state.phase === "playing" && guard < 400) {
  const { phase: _ph, ...c } = state;
  const moves = hasamiShogiMoves(c);
  assert(moves.length > 0, "着手可能");
  const result = applyMove("hasami-shogi", state, state.current, {
    type: "hasami-shogi",
    from: moves[0]!.from,
    to: moves[0]!.to,
  });
  assert(!("error" in result), `進行失敗 ply=${state.ply}`);
  if ("error" in result) throw new Error("unreachable");
  state = result.state as HasamiShogiOnlineState;
  guard++;
}
assert(state.phase === "game-over", "決着");
assert(state.result !== null, "result あり");

console.log("hasami-shogi.test.ts: ok");

import { applyMove, createInitialState } from "./moves";
import type { NineMensMorrisOnlineState } from "./move-types";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const opening = createInitialState("nine-mens-morris") as NineMensMorrisOnlineState;
assert(opening.phase === "playing", "初期 playing");
assert(opening.step === "place", "配置フェーズ");
assert(opening.current === 0, "先手0");

const withFirst = createInitialState("nine-mens-morris", {
  firstPlayer: 1,
}) as NineMensMorrisOnlineState;
assert(withFirst.current === 1, "firstPlayer");

const wrong = applyMove("nine-mens-morris", opening, 1, {
  type: "nine-mens-morris",
  point: 0,
});
assert("error" in wrong && wrong.error === "Not your turn", "手番違い");

const place0 = applyMove("nine-mens-morris", opening, 0, {
  type: "nine-mens-morris",
  point: 0,
});
assert(!("error" in place0), "配置");
if ("error" in place0) throw new Error("unreachable");
let state = place0.state as NineMensMorrisOnlineState;
assert(state.board[0] === 0, "置かれた");
assert(state.current === 1, "手番交代");

const occupied = applyMove("nine-mens-morris", state, 1, {
  type: "nine-mens-morris",
  point: 0,
});
assert("error" in occupied, "占有マス拒否");

// ミル成立 → remove 継続（席0が 0,1,2 を取る）
const script = [0, 3, 1, 4, 2];
state = createInitialState("nine-mens-morris") as NineMensMorrisOnlineState;
for (const point of script) {
  const seat = state.current;
  const result = applyMove("nine-mens-morris", state, seat, {
    type: "nine-mens-morris",
    point,
  });
  assert(!("error" in result), `配置失敗 point=${point}`);
  if ("error" in result) throw new Error("unreachable");
  state = result.state as NineMensMorrisOnlineState;
}
assert(state.step === "remove", "ミル後は取る");
assert(state.current === 0, "同じプレイヤーが取る");
assert(state.removing === true, "removing");

const remove = applyMove("nine-mens-morris", state, 0, {
  type: "nine-mens-morris",
  point: 3,
});
assert(!("error" in remove), "取り");
if ("error" in remove) throw new Error("unreachable");
const afterRemove = remove.state as NineMensMorrisOnlineState;
assert(afterRemove.board[3] === null, "外された");
assert(afterRemove.current === 1, "取り後に手番交代");
assert(afterRemove.step === "place", "配置継続");

console.log("nine-mens-morris.test.ts: ok");

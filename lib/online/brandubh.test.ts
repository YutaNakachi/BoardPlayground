import { brandubhMoves } from "@/lib/play/brandubh";
import {
  parseAttackSeat,
  roleForAttackSeat,
  seatForAttackRole,
} from "./game-options";
import { applyMove, createInitialState } from "./moves";
import type { BrandubhOnlineState } from "./move-types";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

assert(parseAttackSeat({}) === 0, "既定 attackSeat");
assert(parseAttackSeat({ attackSeat: 1 }) === 1, "attackSeat=1");
assert(roleForAttackSeat(0, 0) === 0, "席0が攻め");
assert(roleForAttackSeat(1, 0) === 1, "席1が守り");
assert(seatForAttackRole(0, 1) === 1, "攻め役の席");

const opening = createInitialState("brandubh") as BrandubhOnlineState;
assert(opening.phase === "playing", "初期 playing");
assert(opening.current === 0, "攻め側先手");
assert(opening.attackSeat === 0, "既定席");

const swapped = createInitialState("brandubh", {
  attackSeat: 1,
}) as BrandubhOnlineState;
assert(swapped.attackSeat === 1, "オプション");

const wrong = applyMove("brandubh", opening, 1, {
  type: "brandubh",
  from: 3,
  to: 2,
});
assert("error" in wrong && wrong.error === "Not your turn", "手番違い");

const core = {
  board: opening.board,
  current: opening.current,
  ply: opening.ply,
  result: null,
};
const legal = brandubhMoves(core);
assert(legal.length > 0, "合法手");
const m = legal[0]!;
const applied = applyMove("brandubh", opening, 0, {
  type: "brandubh",
  from: m.from,
  to: m.to,
});
assert(!("error" in applied), "正しい手");
if ("error" in applied) throw new Error("unreachable");
const next = applied.state as BrandubhOnlineState;
assert(next.current === 1, "守り側の手番");
assert(applied.currentPlayer === 1, "currentPlayer は守り席");

const swappedMove = applyMove("brandubh", swapped, 1, {
  type: "brandubh",
  from: m.from,
  to: m.to,
});
assert(!("error" in swappedMove), "attackSeat=1 で席1が攻め");
if ("error" in swappedMove) throw new Error("unreachable");
assert(swappedMove.currentPlayer === 0, "次は守り＝席0");

console.log("brandubh.test.ts: ok");

import {
  legalActionsForPiece,
  type SenkaiAction,
} from "@/lib/play/senkai-senki";
import { applyMove, createInitialState } from "./moves";
import type { SenkaiSenkiOnlineState } from "./move-types";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const opening = createInitialState("senkai-senki") as SenkaiSenkiOnlineState;
assert(opening.phase === "playing", "初期 playing");
assert(opening.current === 0, "先手0");
assert(opening.winner === null, "未決着");

const withFirst = createInitialState("senkai-senki", {
  firstPlayer: 1,
}) as SenkaiSenkiOnlineState;
assert(withFirst.current === 1, "firstPlayer");

const wrong = applyMove("senkai-senki", opening, 1, {
  type: "senkai-senki",
  pieceId: 0,
  action: { kind: "shoot" },
});
assert("error" in wrong && wrong.error === "Not your turn", "手番違い");

let chosen: { pieceId: number; action: SenkaiAction } | null = null;
for (const pieceId of Object.keys(opening.pieces).map(Number)) {
  if (opening.pieces[pieceId]?.owner !== opening.current) continue;
  const actions = legalActionsForPiece(opening, pieceId);
  if (actions.length > 0) {
    chosen = { pieceId, action: actions[0]! };
    break;
  }
}
assert(chosen, "合法手がある");
const applied = applyMove("senkai-senki", opening, 0, {
  type: "senkai-senki",
  pieceId: chosen!.pieceId,
  action: chosen!.action,
});
assert(!("error" in applied), "正しい手");
if ("error" in applied) throw new Error("unreachable");
const next = applied.state as SenkaiSenkiOnlineState;
assert(next.phase === "playing" || next.phase === "game-over", "phase 更新");

const illegal = applyMove("senkai-senki", opening, 0, {
  type: "senkai-senki",
  pieceId: chosen!.pieceId,
  action: { kind: "move", to: 99 },
});
assert("error" in illegal, "非法手拒否");

console.log("senkai-senki.test.ts: ok");

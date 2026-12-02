import { applyMove, createInitialState } from "./moves";
import type { GivenFourOnlineState } from "./move-types";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

const opening = createInitialState("given-four") as GivenFourOnlineState;
assert(opening.phase === "playing", "初期は playing");
assert(opening.step === "give", "初手は渡す");
assert(opening.current === 0, "既定の先手は席0");
assert(opening.holding === null, "初期は所持駒なし");
assert(opening.pool.length === 16, "プール16枚");
assert(opening.squareWins === false, "既定は上級オフ");

const withOptions = createInitialState("given-four", {
  firstPlayer: 1,
  squareWins: true,
}) as GivenFourOnlineState;
assert(withOptions.current === 1, "先手オプション");
assert(withOptions.squareWins === true, "上級オプション");

const illegalPlace = applyMove("given-four", opening, 0, {
  type: "place",
  index: 0,
});
assert("error" in illegalPlace, "初手の置きは拒否");

const wrongSeat = applyMove("given-four", opening, 1, {
  type: "give",
  piece: 3,
});
assert("error" in wrongSeat && wrongSeat.error === "Not your turn", "手番違い拒否");

const afterGive = applyMove("given-four", opening, 0, {
  type: "give",
  piece: 3,
});
assert(!("error" in afterGive), "正しい渡し");
if ("error" in afterGive) throw new Error("unreachable");
const giveState = afterGive.state as GivenFourOnlineState;
assert(giveState.step === "place", "渡し後は置く");
assert(giveState.holding === 3, "渡した駒を所持");
assert(giveState.current === 1, "相手の置く番");
assert(afterGive.currentPlayer === 1, "currentPlayer は相手");

const badPiece = applyMove("given-four", opening, 0, {
  type: "give",
  piece: 99,
});
assert("error" in badPiece, "不正な駒は拒否");

const afterPlace = applyMove("given-four", giveState, 1, {
  type: "place",
  index: 0,
});
assert(!("error" in afterPlace), "正しい置き");
if ("error" in afterPlace) throw new Error("unreachable");
const placeState = afterPlace.state as GivenFourOnlineState;
assert(placeState.board[0] === 3, "盤に置かれた");
assert(placeState.step === "give", "置き後は渡す");
assert(placeState.current === 1, "置いた側が次に渡す");
assert(placeState.holding === null, "所持クリア");

// 決着（横一列で shade=0 を共有）
let winState = createInitialState("given-four") as GivenFourOnlineState;
const script: Array<{ seat: number; move: { type: "give"; piece: number } | { type: "place"; index: number } }> = [
  { seat: 0, move: { type: "give", piece: 0 } },
  { seat: 1, move: { type: "place", index: 0 } },
  { seat: 1, move: { type: "give", piece: 2 } },
  { seat: 0, move: { type: "place", index: 1 } },
  { seat: 0, move: { type: "give", piece: 4 } },
  { seat: 1, move: { type: "place", index: 2 } },
  { seat: 1, move: { type: "give", piece: 6 } },
  { seat: 0, move: { type: "place", index: 3 } },
];
for (const step of script) {
  const result = applyMove("given-four", winState, step.seat, step.move);
  assert(!("error" in result), `勝敗シナリオ失敗: ${JSON.stringify(step)}`);
  if ("error" in result) throw new Error("unreachable");
  winState = result.state as GivenFourOnlineState;
}
assert(winState.phase === "game-over", "決着で game-over");
assert(winState.result?.kind === "win", "勝ち結果");
assert(winState.result?.kind === "win" && winState.result.winner === 0, "置いた側が勝ち");

console.log("given-four.test.ts: ok");

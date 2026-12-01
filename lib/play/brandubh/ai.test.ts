import assert from "node:assert/strict";
import { applyBrandubhMove, initialBrandubh, type BrandubhState } from "../brandubh";
import { chooseMove } from "./ai";

const capture: BrandubhState = { ...initialBrandubh(), board: Array(49).fill(null) };
capture.board[7] = { player: 0 };
capture.board[16] = { player: 0 };
capture.board[15] = { player: 1, king: true };

const escape: BrandubhState = { ...initialBrandubh(), board: Array(49).fill(null), current: 1 };
escape.board[3] = { player: 0 };
escape.board[7] = { player: 1, king: true };

for (const difficulty of ["easy", "normal"] as const) {
  for (const [state, reason] of [[capture, "king-captured"], [escape, "escape"]] as const) {
    const move = chooseMove(state, difficulty);
    assert(move);
    const finished = applyBrandubhMove(state, move);
    assert.deepEqual(finished.result, { winner: state.current, reason });
    assert.equal(chooseMove(finished, difficulty), null);
  }
}

// 普通の攻め側は、次の手で王が脱出できる進路をふさぐ。
const threat: BrandubhState = { ...initialBrandubh(), board: Array(49).fill(null) };
threat.board[8] = { player: 0 };
threat.board[28] = { player: 0 };
threat.board[14] = { player: 1, king: true };
assert.deepEqual(chooseMove(threat, "normal"), { from: 8, to: 7 });

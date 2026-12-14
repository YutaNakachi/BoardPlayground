import assert from "node:assert/strict";
import {
  FULL_CHECKS,
  SMUGGLE_ROUNDS,
  createSmuggle,
  inspect,
  inspectOutcome,
  inspectorOf,
  maxPack,
  nextRound,
  packCoins,
  runnerOf,
  type InspectAction,
  type SmuggleState,
} from "./coin-smuggling";

// 運び屋と検査官は毎回交代し、先手から運ぶ
{
  const s = createSmuggle(1);
  assert.equal(runnerOf(s), 1);
  assert.equal(inspectorOf(s), 0);
  assert.equal(runnerOf({ ...s, round: 1 }), 0);
}

// 入れられるのは 0〜10 枚、かつ手持ちまで
{
  const s = createSmuggle(0);
  assert.equal(maxPack(s), 10);
  assert.equal(packCoins(s, 11), null);
  assert.equal(packCoins(s, -1), null);
  assert.equal(packCoins(s, 2.5), null);
  assert.equal(maxPack({ ...s, stash: [4, 20] }), 4);
  assert.equal(packCoins({ ...s, stash: [4, 20] }, 5), null);
  // 入れる前に検査はできない
  assert.equal(inspect(s, "pass"), null);
}

// 検査の結果
assert.equal(inspectOutcome(7, "pass"), "passed");
assert.equal(inspectOutcome(5, "light"), "missed");
assert.equal(inspectOutcome(6, "light"), "caught");
assert.equal(inspectOutcome(1, "full"), "caught");
assert.equal(inspectOutcome(0, "full"), "passed");

function play(state: SmuggleState, carry: number, action: InspectAction) {
  const opened = inspect(packCoins(state, carry)!, action);
  assert.ok(opened);
  return opened;
}

// 得点：通れば運び屋、見つかれば検査官。検査の費用は検査官から引く
{
  let s = createSmuggle(0);
  s = play(s, 4, "pass");
  assert.deepEqual(s.scores, [4, 0]);
  assert.equal(s.last?.outcome, "passed");
  s = nextRound(s)!;
  s = play(s, 7, "light"); // 運び屋は1。7枚は軽い検査で見つかり、検査官0が 7 − 1
  assert.deepEqual(s.scores, [4 + 7 - 1, 0]);
  assert.equal(s.last?.outcome, "caught");
  assert.deepEqual(s.stash, [16, 13]);
  s = nextRound(s)!;
  s = play(s, 5, "full"); // 運び屋は0。徹底検査は1人2回まで
  assert.deepEqual(s.fullChecks, [FULL_CHECKS, FULL_CHECKS - 1]);
  assert.equal(s.last?.outcome, "caught");
}

// 徹底検査を使い切ると選べない
{
  let s = createSmuggle(0);
  s = nextRound(play(s, 0, "full"))!;
  s = nextRound(play(s, 0, "pass"))!;
  s = nextRound(play(s, 0, "full"))!;
  s = nextRound(play(s, 0, "pass"))!;
  const packed = packCoins(s, 1)!;
  assert.equal(inspect(packed, "full"), null);
  assert.ok(inspect(packed, "light"));
}

// 8回で終わり、得点の多い方が勝つ。同点は引き分け
{
  let s = createSmuggle(0);
  for (let i = 0; i < SMUGGLE_ROUNDS; i++) {
    s = nextRound(play(s, runnerOf(s) === 0 ? 3 : 2, "pass"))!;
  }
  assert.equal(s.step, "over");
  assert.deepEqual(s.scores, [12, 8]);
  assert.equal(s.winner, 0);
  assert.equal(s.history.length, SMUGGLE_ROUNDS);
  assert.equal(nextRound(s), null);

  let d = createSmuggle(0);
  for (let i = 0; i < SMUGGLE_ROUNDS; i++) d = nextRound(play(d, 1, "pass"))!;
  assert.equal(d.winner, "draw");
}

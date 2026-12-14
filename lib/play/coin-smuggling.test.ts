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

// 手持ちを使い切ったら、そのあとは0枚しか入れられない
{
  let s = createSmuggle(0);
  s = nextRound(play(s, 10, "pass"))!; // 0 が 10 枚
  s = nextRound(play(s, 0, "pass"))!;
  s = nextRound(play(s, 10, "pass"))!; // 0 の手持ちは 0
  s = nextRound(play(s, 0, "pass"))!;
  assert.equal(runnerOf(s), 0);
  assert.equal(s.stash[0], 0);
  assert.equal(maxPack(s), 0);
  assert.equal(packCoins(s, 1), null);
  assert.ok(packCoins(s, 0));
}

// 空のカバンを調べると費用だけ払う。徹底検査は1回分減る。得点はマイナスにもなる
{
  let s = createSmuggle(0);
  s = play(s, 0, "full");
  assert.equal(s.last?.outcome, "passed");
  assert.deepEqual(s.scores, [0, -2]);
  assert.deepEqual(s.fullChecks, [FULL_CHECKS, FULL_CHECKS - 1]);
  s = nextRound(s)!;
  s = play(s, 0, "light");
  assert.equal(s.last?.outcome, "passed");
  assert.deepEqual(s.scores, [-1, -2]);
}

// 軽い検査で5枚以下は見逃し：運び屋の得点になり、検査官は費用を払う
{
  const s = play(createSmuggle(0), 5, "light");
  assert.equal(s.last?.outcome, "missed");
  assert.deepEqual(s.scores, [5, -1]);
  assert.deepEqual(s.stash, [15, 20]);
  assert.deepEqual(s.fullChecks, [FULL_CHECKS, FULL_CHECKS]);
}

// 手順の外の操作は受け付けない
{
  const s = createSmuggle(0);
  const packed = packCoins(s, 3)!;
  assert.equal(packCoins(packed, 2), null); // 詰め直しはできない
  assert.equal(nextRound(s), null);
  assert.equal(nextRound(packed), null);
  const opened = inspect(packed, "pass")!;
  assert.equal(inspect(opened, "light"), null); // 2回目の検査はできない
  assert.equal(packCoins(opened, 1), null);
}

// 徹底検査の回数は各自のもの。相手が使っても自分の分は減らない
{
  let s = createSmuggle(0);
  s = nextRound(play(s, 1, "full"))!; // 検査官1
  s = nextRound(play(s, 1, "full"))!; // 検査官0
  s = nextRound(play(s, 1, "full"))!; // 検査官1（使い切り）
  assert.deepEqual(s.fullChecks, [1, 0]);
  const packed = packCoins(s, 1)!; // 検査官0
  assert.ok(inspect(packed, "full"));
}

// 先手が1でも、8回でそれぞれ4回ずつ運ぶ
{
  let s = createSmuggle(1);
  const runs = [0, 0];
  for (let i = 0; i < SMUGGLE_ROUNDS; i++) {
    runs[runnerOf(s)]++;
    s = nextRound(play(s, 0, "pass"))!;
  }
  assert.deepEqual(runs, [4, 4]);
  assert.equal(s.history[0]?.runner, 1);
}

// でたらめに最後まで遊んでも、得点・手持ち・徹底検査の帳尻が合う
{
  let seed = 7;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const actions: InspectAction[] = ["pass", "light", "full"];
  for (let game = 0; game < 300; game++) {
    let s = createSmuggle(rand() < 0.5 ? 0 : 1);
    while (s.step !== "over") {
      s = packCoins(s, Math.floor(rand() * (maxPack(s) + 1)))!;
      let action = actions[Math.floor(rand() * 3)]!;
      if (action === "full" && s.fullChecks[inspectorOf(s)] === 0) action = "light";
      s = nextRound(inspect(s, action)!)!;
    }
    for (const p of [0, 1] as const) {
      const carried = s.history.filter((h) => h.runner === p).reduce((n, h) => n + h.carried, 0);
      assert.equal(s.stash[p], 20 - carried);
      assert.ok(s.stash[p] >= 0);
      const used = s.history.filter((h) => h.runner !== p && h.action === "full").length;
      assert.equal(s.fullChecks[p], FULL_CHECKS - used);
      const expected = s.history.reduce((n, h) => {
        if (h.runner === p) return h.outcome === "caught" ? n : n + h.carried;
        const cost = h.action === "pass" ? 0 : h.action === "light" ? 1 : 2;
        return n - cost + (h.outcome === "caught" ? h.carried : 0);
      }, 0);
      assert.equal(s.scores[p], expected);
    }
    const [a, b] = s.scores;
    assert.equal(s.winner, a === b ? "draw" : a > b ? 0 : 1);
  }
}

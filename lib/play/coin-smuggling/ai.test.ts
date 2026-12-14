import assert from "node:assert/strict";
import {
  createSmuggle,
  inspect,
  nextRound,
  packCoins,
  type SmuggleState,
} from "@/lib/play/coin-smuggling";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  chooseSmuggleCarry,
  chooseSmuggleInspect,
  runPayoff,
  smuggleGameValue,
  smugglePolicy,
  solveColumnPlayer,
  solveRowPlayer,
} from "./ai";

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

// 行列ゲームの解き方：じゃんけん型は 1/3 ずつ、値 0
{
  const rps = [
    [0, -1, 1],
    [1, 0, -1],
    [-1, 1, 0],
  ];
  const row = solveRowPlayer(rps);
  assert.ok(close(row.value, 0));
  row.strategy.forEach((p) => assert.ok(close(p, 1 / 3)));
  solveColumnPlayer(rps).forEach((p) => assert.ok(close(p, 1 / 3)));
  // 支配される行は使わない
  const dominated = solveRowPlayer([
    [3, 3],
    [1, 1],
  ]);
  assert.ok(close(dominated.value, 3));
  assert.ok(close(dominated.strategy[0]!, 1));
}

// 1回の点差：通す / 軽い検査（6枚以上で没収）/ 徹底検査
assert.equal(runPayoff(4, "pass"), 4);
assert.equal(runPayoff(5, "light"), 5 + 1);
assert.equal(runPayoff(6, "light"), -6 + 1);
assert.equal(runPayoff(3, "full"), -3 + 2);
assert.equal(runPayoff(0, "full"), 0 + 2);

// 回ごとに後ろから解いた値（Python の線形計画で求めた 7.148 と一致）
assert.ok(Math.abs(smuggleGameValue() - 7.148) < 0.01, `value ${smuggleGameValue()}`);
// 1回目：運び屋は3枚が中心、検査官は通すと徹底検査をほぼ半々
{
  const first = smugglePolicy(0, 20, 2);
  assert.ok(first.carry[3]! > 0.8);
  const full = first.inspect[first.actions.indexOf("full")]!;
  assert.ok(full > 0.4 && full < 0.6);
}
// 徹底検査を使い切ったら、軽い検査を使う
{
  const noFull = smugglePolicy(2, 20, 0);
  assert.deepEqual(noFull.actions, ["pass", "light"]);
  assert.ok(noFull.inspect[1]! > 0.1);
  assert.ok(noFull.carry.slice(6).reduce((s, p) => s + p, 0) < 0.2);
}

// CPU の手は、どの難易度でもルールの範囲に入る
for (const d of ["easy", "normal", "hard"] as CpuDifficulty[]) {
  const random = seeded(7);
  for (let i = 0; i < 200; i++) {
    let state: SmuggleState = createSmuggle(i % 2 === 0 ? 0 : 1);
    while (state.step !== "over") {
      const carry = chooseSmuggleCarry(state, d, random);
      const packed = packCoins(state, carry);
      assert.ok(packed, `${d}: carry ${carry} rejected`);
      const action = chooseSmuggleInspect(packed, d, random);
      const opened = inspect(packed, action);
      assert.ok(opened, `${d}: ${action} rejected`);
      state = nextRound(opened)!;
    }
    assert.ok(state.stash.every((s) => s >= 0));
    assert.ok(state.fullChecks.every((f) => f >= 0));
  }
}

// 強い CPU は弱い CPU に勝ち越す
{
  const random = seeded(11);
  let hardWins = 0;
  let easyWins = 0;
  for (let i = 0; i < 400; i++) {
    const hardSeat = (i % 2) as 0 | 1;
    let state: SmuggleState = createSmuggle((i >> 1) % 2 === 0 ? 0 : 1);
    while (state.step !== "over") {
      const runner = state.round % 2 === 0 ? state.first : state.first === 0 ? 1 : 0;
      const runnerLevel: CpuDifficulty = runner === hardSeat ? "hard" : "easy";
      const packed = packCoins(state, chooseSmuggleCarry(state, runnerLevel, random))!;
      const inspectorLevel: CpuDifficulty = runner === hardSeat ? "easy" : "hard";
      state = nextRound(inspect(packed, chooseSmuggleInspect(packed, inspectorLevel, random))!)!;
    }
    if (state.winner === hardSeat) hardWins += 1;
    else if (state.winner !== "draw") easyWins += 1;
  }
  assert.ok(hardWins > easyWins * 1.5, `hard ${hardWins} vs easy ${easyWins}`);
}

// 手持ちが0枚なら、どの強さでも0枚。手持ちが少なければそれ以下
{
  const levels: CpuDifficulty[] = ["easy", "normal", "hard"];
  for (const d of levels) {
    for (let i = 0; i < 50; i++) {
      const r = seeded(100 + i);
      const empty: SmuggleState = { ...createSmuggle(0), round: 4, stash: [0, 20] };
      assert.equal(chooseSmuggleCarry(empty, d, r), 0);
      const few: SmuggleState = { ...createSmuggle(0), round: 6, stash: [3, 20] };
      assert.ok(chooseSmuggleCarry(few, d, r) <= 3);
    }
  }
}

// 徹底検査が残っていなければ、どの強さでも選ばない
{
  const levels: CpuDifficulty[] = ["easy", "normal", "hard"];
  for (const d of levels) {
    for (let i = 0; i < 100; i++) {
      const s = packCoins({ ...createSmuggle(0), round: 2, fullChecks: [2, 0] }, 4)!;
      assert.notEqual(chooseSmuggleInspect(s, d, seeded(i)), "full");
    }
  }
}

// CPU の検査はカバンの中身を見ない：同じ乱数なら、何枚入っていても同じ選択
{
  const levels: CpuDifficulty[] = ["easy", "normal", "hard"];
  for (const d of levels) {
    for (let i = 0; i < 30; i++) {
      const base = createSmuggle(0);
      const picks = [0, 3, 6, 10].map((n) => chooseSmuggleInspect(packCoins(base, n)!, d, seeded(i)));
      assert.ok(picks.every((p) => p === picks[0]), `${d}: ${picks.join(",")}`);
    }
  }
}

// 最後の運びで徹底検査が残っていなければ、運び屋はほぼ5枚（軽い検査を抜けられる上限）、
// 検査官は約4回に1回だけ軽く調べる。手持ち0なら値は0
{
  const last = smugglePolicy(3, 20, 0);
  assert.ok(last.carry[5]! > 0.9, `p(5)=${last.carry[5]}`);
  const light = last.inspect[last.actions.indexOf("light")]!;
  assert.ok(Math.abs(light - 0.25) < 0.02, `light=${light}`);
  assert.ok(Math.abs(last.value - 5.25) < 0.01);
  assert.equal(smugglePolicy(3, 0, 2).value, 0);
}

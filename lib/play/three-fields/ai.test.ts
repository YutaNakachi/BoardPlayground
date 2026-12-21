import assert from "node:assert/strict";
import type { CpuDifficulty } from "../cpu/types";
import {
  createThreeFields,
  isLegalPlacement,
  legalPlacements,
  publicView,
  submitPlacement,
  type ThreeFieldsState,
  type ThreeFieldsView,
} from "../three-fields";
import { chooseThreeFieldsPlacement, finalRoundMatrix, outcome3, secondRoundMatrix, solveMatrixGame } from "./ai";

function seeded(seed: number) {
  let x = seed;
  return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
}

// 行列ゲームの解：じゃんけんは 1/3 ずつで値 0、2×2 の混合戦略
{
  const rps = solveMatrixGame([
    [0, -1, 1],
    [1, 0, -1],
    [-1, 1, 0],
  ]);
  assert.ok(Math.abs(rps.value) < 1e-9);
  for (const p of rps.row) assert.ok(Math.abs(p - 1 / 3) < 1e-9);
  const g = solveMatrixGame([
    [3, -1],
    [-2, 1],
  ]);
  assert.ok(Math.abs(g.value - 1 / 7) < 1e-9);
  assert.ok(Math.abs(g.row[0]! - 3 / 7) < 1e-9);
}

// 2回目の行列は、各マスを素直に 6×6 で解いた値と一致する
{
  const myHand = [1, 2, 4, 6, 7, 9];
  const oppHand = [2, 3, 5, 6, 8, 9];
  const diff = [2, -3, 1];
  const { mine, theirs, payoff } = secondRoundMatrix(diff, myHand, oppHand);
  const rand = seeded(7);
  for (let k = 0; k < 40; k++) {
    const i = Math.floor(rand() * mine.length);
    const j = Math.floor(rand() * theirs.length);
    const a = mine[i]!;
    const b = theirs[j]!;
    const d = diff.map((v, f) => v + a[f]! - b[f]!);
    const ra = legalPlacements(myHand.filter((c) => !a.includes(c)));
    const rb = legalPlacements(oppHand.filter((c) => !b.includes(c)));
    const naive = solveMatrixGame(ra.map((x) => rb.map((y) => outcome3(d[0]! + x[0] - y[0], d[1]! + x[1] - y[1], d[2]! + x[2] - y[2]))));
    assert.ok(Math.abs(naive.value - payoff[i * theirs.length + j]!) < 1e-9);
  }
}

// 最終回で必ず勝てる並べ方があれば、上級はそれを選ぶ
{
  const view: ThreeFieldsView = {
    round: 2,
    battle: 0,
    myHand: [1, 2, 9],
    oppHand: [3, 4, 5],
    myRows: [
      [3, 4, 8],
      [5, 6, 7],
    ],
    oppRows: [
      [2, 7, 1],
      [9, 8, 6],
    ],
    wins: [0, 0],
  };
  // 差は [-3, -5, +8]。右はどう置いても取れ、左に 9 を置けば左も必ず取れる
  for (let i = 0; i < 20; i++) {
    const p = chooseThreeFieldsPlacement(view, "hard", seeded(i));
    assert.equal(p[0], 9);
  }
  const { payoff, mine } = finalRoundMatrix([-3, -5, 8], view.myHand, view.oppHand);
  const sureRows = mine.filter((_, i) => [0, 1, 2, 3, 4, 5].every((j) => payoff[i * 6 + j] === 1));
  assert.ok(sureRows.length === 2 && sureRows.every((p) => p[0] === 9));
}

// CPU が受け取るのは公開情報だけ：相手が伏せた札で入力も出力も変わらない
{
  const base = submitPlacement(createThreeFields(), 0, [4, 5, 6])!;
  const other = submitPlacement(createThreeFields(), 0, [9, 1, 2])!;
  assert.deepEqual(publicView(base, 1), publicView(other, 1));
  for (const level of ["easy", "normal", "hard"] as const) {
    assert.deepEqual(
      chooseThreeFieldsPlacement(publicView(base, 1), level, seeded(3)),
      chooseThreeFieldsPlacement(publicView(other, 1), level, seeded(3))
    );
  }
}

function battle(a: CpuDifficulty, b: CpuDifficulty, rand: () => number): 0 | 1 | null {
  let s: ThreeFieldsState = createThreeFields();
  while (s.step === "place") {
    const p0 = chooseThreeFieldsPlacement(publicView(s, 0), a, rand);
    const p1 = chooseThreeFieldsPlacement(publicView(s, 1), b, rand);
    assert.ok(isLegalPlacement(s.hands[0], p0));
    assert.ok(isLegalPlacement(s.hands[1], p1));
    s = submitPlacement(submitPlacement(s, 0, p0)!, 1, p1)!;
  }
  return s.results[0]!.winner;
}

/** 上級の勝率（引き分けを除く）。席は交互に入れ替える */
function hardWinRate(opponent: CpuDifficulty, n: number, seed: number): number {
  const rand = seeded(seed);
  let w = 0;
  let l = 0;
  for (let i = 0; i < n; i++) {
    const flip = i % 2 === 1;
    const r = flip ? battle(opponent, "hard", rand) : battle("hard", opponent, rand);
    if (r === null) continue;
    if ((r === 0) !== flip) w++;
    else l++;
  }
  return w / (w + l);
}

// 上級は初級に 85% 以上、中級に 60% 以上勝つ（1戦単位、引き分けを除く）
{
  const vsEasy = hardWinRate("easy", 200, 11);
  const vsNormal = hardWinRate("normal", 200, 12);
  assert.ok(vsEasy >= 0.85, `上級 vs 初級 ${vsEasy}`);
  assert.ok(vsNormal >= 0.6, `上級 vs 中級 ${vsNormal}`);
}

// 上級の1手は十分速い（2回目の 120×120 が一番重い）
{
  let s = submitPlacement(submitPlacement(createThreeFields(), 0, [9, 5, 1])!, 1, [2, 6, 7])!;
  const t = performance.now();
  chooseThreeFieldsPlacement(publicView(s, 0), "hard", seeded(1));
  assert.ok(performance.now() - t < 500);
  s = submitPlacement(s, 0, [8, 4, 2])!;
  assert.ok(s);
}

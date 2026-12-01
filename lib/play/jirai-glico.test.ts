import assert from "node:assert/strict";
import {
  GOAL_STEP,
  HAND_STEPS,
  MAX_ROUNDS,
  MINE_COUNT,
  MINE_DROP,
  initialJiraiGlico,
  isValidMineSet,
  jankenWinner,
  minesReady,
  resolveJanken,
  withMines,
  type JiraiGlicoState,
} from "./jirai-glico";
import { chooseHand, chooseMines } from "./jirai-glico/ai";

assert.equal(jankenWinner("rock", "rock"), null);
assert.equal(jankenWinner("rock", "scissors"), 0);
assert.equal(jankenWinner("rock", "paper"), 1);
assert.equal(jankenWinner("scissors", "paper"), 0);
assert.equal(jankenWinner("paper", "rock"), 0);
assert.equal(HAND_STEPS.rock, 3);
assert.equal(HAND_STEPS.scissors, 6);
assert.equal(HAND_STEPS.paper, 6);

assert.equal(isValidMineSet([1, 2, 3]), true);
assert.equal(isValidMineSet([1, 1, 2]), false);
assert.equal(isValidMineSet([0, 1, 2]), false);
assert.equal(isValidMineSet([1, 2, 46]), false);
assert.equal(isValidMineSet([1, 2]), false);

const empty = initialJiraiGlico();
assert.deepEqual(empty.positions, [0, 0]);
assert.equal(minesReady(empty), false);
assert.equal(resolveJanken(empty, "rock", "scissors"), empty);

const placed = withMines(withMines(empty, 0, [3, 9, 15]), 1, [6, 12, 18]);
assert.equal(minesReady(placed), true);
assert.deepEqual(placed.mines[0], [3, 9, 15]);

const tie = resolveJanken(placed, "rock", "rock");
assert.equal(tie.round, 0);
assert.equal(tie.lastEvent?.winner, null);
assert.deepEqual(tie.positions, [0, 0]);

const win0 = resolveJanken(placed, "rock", "scissors");
assert.equal(win0.round, 1);
assert.equal(win0.positions[0], 3);
assert.equal(win0.positions[1], 0);
assert.equal(win0.lastEvent?.hitOpponentMine, false);

// 自分の地雷に止まる → 下がらず公開
const onOwn = resolveJanken(
  { ...placed, positions: [0, 0] },
  "rock",
  "scissors"
);
assert.equal(onOwn.positions[0], 3);
assert.equal(onOwn.lastEvent?.revealedOwnMine, true);
assert.ok(onOwn.revealed.some((m) => m.owner === 0 && m.step === 3 && !m.disabled));

// 相手の地雷に止まる → 10段下がり無効化
const towardOpp: JiraiGlicoState = {
  ...placed,
  positions: [3, 0],
  mines: [[3, 9, 15], [6, 12, 18]],
  revealed: [],
  round: 0,
  result: null,
  lastEvent: null,
};
const hit = resolveJanken(towardOpp, "rock", "scissors");
assert.equal(hit.positions[0], Math.max(0, 6 - MINE_DROP));
assert.equal(hit.lastEvent?.hitOpponentMine, true);
assert.equal(hit.lastEvent?.landedStep, 6);
assert.ok(hit.revealed.some((m) => m.owner === 1 && m.step === 6 && m.disabled));

// 無効化済みは再発動しない
const again = resolveJanken(
  { ...hit, positions: [0, 0] },
  "rock",
  "paper"
);
assert.equal(again.positions[1], 6);
assert.equal(again.lastEvent?.hitOpponentMine, false);

// 通過では発動しない（3→9 で6を通過。止まりは9）
const passThrough = resolveJanken(
  {
    ...placed,
    positions: [3, 0],
    mines: [[1, 2, 4], [6, 12, 18]],
    revealed: [],
  },
  "paper",
  "rock"
);
assert.equal(passThrough.positions[0], 9);
assert.equal(passThrough.lastEvent?.hitOpponentMine, false);

// ゴール（ちょうどでなくてよい）
const nearGoal = resolveJanken(
  {
    ...placed,
    positions: [43, 0],
  },
  "rock",
  "scissors"
);
assert.equal(nearGoal.positions[0], 46);
assert.deepEqual(nearGoal.result, { winner: 0, reason: "goal" });

const overshoot = resolveJanken(
  {
    ...placed,
    positions: [10, 41],
  },
  "rock",
  "paper"
);
assert.ok((overshoot.positions[1] ?? 0) >= GOAL_STEP);
assert.deepEqual(overshoot.result, { winner: 1, reason: "goal" });

// 200回上限・高い方の勝ち / 同点引き分け
const limitWin: JiraiGlicoState = {
  ...placed,
  positions: [20, 10],
  round: MAX_ROUNDS - 1,
};
const limited = resolveJanken(limitWin, "rock", "scissors");
assert.equal(limited.round, MAX_ROUNDS);
assert.deepEqual(limited.result, { winner: 0, reason: "limit" });

const limitDraw: JiraiGlicoState = {
  ...placed,
  positions: [10, 10],
  mines: [[1, 2, 4], [5, 7, 8]],
  revealed: [],
  round: MAX_ROUNDS - 1,
};
const drawn = resolveJanken(limitDraw, "scissors", "paper");
assert.equal(drawn.positions[0], 16);
assert.equal(drawn.positions[1], 10);
assert.deepEqual(drawn.result, { winner: 0, reason: "limit" });

const trueDraw: JiraiGlicoState = {
  ...limitDraw,
  positions: [10, 16],
  round: MAX_ROUNDS - 1,
};
const drawnEven = resolveJanken(trueDraw, "scissors", "paper");
assert.equal(drawnEven.positions[0], 16);
assert.equal(drawnEven.positions[1], 16);
assert.deepEqual(drawnEven.result, { winner: null, reason: "limit" });

// 0未満にならない
const nearZero: JiraiGlicoState = {
  ...placed,
  positions: [0, 0],
  mines: [[1, 2, 4], [3, 9, 15]],
};
const dropped = resolveJanken(nearZero, "rock", "scissors");
assert.equal(dropped.positions[0], 0);
assert.equal(dropped.lastEvent?.hitOpponentMine, true);

const minesEasy = chooseMines("easy", () => 0.1);
assert.equal(minesEasy.length, MINE_COUNT);
assert.equal(isValidMineSet(minesEasy), true);
const minesNormal = chooseMines("normal", () => 0.2);
assert.equal(isValidMineSet(minesNormal), true);

const hand = chooseHand(placed, 1, "normal");
assert.ok(["rock", "scissors", "paper"].includes(hand));
const handEasy = chooseHand(placed, 0, "easy");
assert.ok(["rock", "scissors", "paper"].includes(handEasy));

// 公開地雷を避ける（普通）
const avoid: JiraiGlicoState = {
  ...placed,
  positions: [0, 0],
  revealed: [{ owner: 1, step: 3, disabled: false }],
};
const safe = chooseHand(avoid, 0, "normal");
assert.notEqual(safe, "rock");

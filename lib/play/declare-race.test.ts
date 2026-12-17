import assert from "node:assert/strict";
import {
  RACE_GOAL,
  SECOND_START,
  createRace,
  currentCyclePlays,
  declareMove,
  judge,
  judgeOf,
  moverOf,
  nextTurn,
  type RaceState,
} from "./declare-race";

function play(s: RaceState, card: number, declared: number, j: "believe" | "doubt"): RaceState {
  const d = declareMove(s, card, declared);
  assert.ok(d);
  const r = judge(d, j);
  assert.ok(r);
  return r.step === "reveal" ? nextTurn(r)! : r;
}

// 後手は2マス目から。先手から交互に宣言する
{
  const s = createRace(1);
  assert.deepEqual(s.positions, [SECOND_START, 0]);
  assert.equal(moverOf(s), 1);
  assert.equal(judgeOf(s), 0);
}

// 手札にないカード・範囲外の宣言は出せない
{
  const s = createRace(0);
  assert.equal(declareMove(s, 7, 3), null);
  assert.equal(declareMove(s, 3, 0), null);
  assert.equal(declareMove(s, 3, 7), null);
  assert.equal(judge(s, "believe"), null);
}

// 信じる: 宣言どおり進む（うそでも）
{
  const s = play(createRace(0), 1, 6, "believe");
  assert.deepEqual(s.positions, [6, SECOND_START]);
  assert.deepEqual(s.hands[0], [2, 3, 4, 5, 6]);
  assert.equal(moverOf(s), 1);
}

// 疑って正直（少なく言ったのも正直）: 宣言どおり進み、疑った側が2戻る
{
  const s = play(createRace(0), 5, 4, "doubt");
  assert.deepEqual(s.positions, [4, 0]);
  assert.equal(s.last?.outcome, "honest");
}

// 疑ってうそ: 進まずに2戻る。0より下には戻らない
{
  let s = play(createRace(0), 6, 6, "believe");
  s = play(s, 1, 1, "believe");
  s = play(s, 1, 5, "doubt");
  assert.deepEqual(s.positions, [4, 3]);
  s = play(s, 2, 6, "doubt");
  assert.deepEqual(s.positions, [4, 1]);
  const t = play(createRace(0), 1, 4, "doubt");
  assert.deepEqual(t.positions, [0, SECOND_START]);
}

// 6枚使い切ると全部戻り、次の巡目になる
{
  let s = createRace(0);
  for (const c of [1, 2, 3, 4, 5]) {
    s = play(s, c, 1, "believe");
    s = play(s, c, 1, "believe");
  }
  assert.equal(currentCyclePlays(s, 0).length, 5);
  s = play(s, 6, 1, "believe");
  assert.deepEqual(s.hands[0], [1, 2, 3, 4, 5, 6]);
  assert.equal(s.cycles[0], 1);
  assert.equal(currentCyclePlays(s, 0).length, 0);
}

// ゴールはちょうどでなくてよく、着いた時点で勝ち
{
  let s: RaceState = { ...createRace(0), positions: [RACE_GOAL - 2, 10] };
  s = play(s, 6, 6, "doubt");
  assert.equal(s.step, "over");
  assert.equal(s.winner, 0);
  assert.equal(nextTurn(s), null);
}

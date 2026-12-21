import assert from "node:assert/strict";
import {
  BATTLES_PER_MATCH,
  battleWinner,
  battleWins,
  createThreeFields,
  fieldOwners,
  isLegalPlacement,
  legalPlacements,
  matchWinner,
  nextBattle,
  publicView,
  resolveBattle,
  submitPlacement,
  type BattleResult,
  type Placement,
  type ThreeFieldsState,
} from "./three-fields";

function playRound(s: ThreeFieldsState, p0: Placement, p1: Placement): ThreeFieldsState {
  const a = submitPlacement(s, 0, p0);
  assert.ok(a);
  const b = submitPlacement(a, 1, p1);
  assert.ok(b);
  return b;
}

function playBattle(s: ThreeFieldsState, rows0: Placement[], rows1: Placement[]): ThreeFieldsState {
  for (let r = 0; r < 3; r++) s = playRound(s, rows0[r]!, rows1[r]!);
  return s;
}

const result = (winner: BattleResult["winner"]): BattleResult => ({
  totals: [
    [0, 0, 0],
    [0, 0, 0],
  ],
  fieldOwners: [null, null, null],
  winner,
});

// 置き方の数：最初は 9×8×7、最後は 3 枚の並べ方 6 通り
{
  assert.equal(legalPlacements([1, 2, 3, 4, 5, 6, 7, 8, 9]).length, 504);
  assert.equal(legalPlacements([1, 2, 3, 4, 5, 6]).length, 120);
  assert.equal(legalPlacements([2, 5, 9]).length, 6);
}

// 同じ札を2つの場に置けない・持っていない札は置けない・3枚ちょうど
{
  const hand = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  assert.equal(isLegalPlacement(hand, [3, 3, 4]), false);
  assert.equal(isLegalPlacement(hand, [1, 2, 10]), false);
  assert.equal(isLegalPlacement(hand, [1, 2]), false);
  assert.equal(isLegalPlacement(hand, [1, 2, 3, 4]), false);
  assert.equal(isLegalPlacement(hand, [9, 1, 5]), true);
  const s = createThreeFields();
  assert.equal(submitPlacement(s, 0, [3, 3, 4]), null);
}

// 使った札は同じ戦では再使用できない。次の戦で戻る
{
  let s = playRound(createThreeFields(), [9, 8, 7], [1, 2, 3]);
  assert.deepEqual(s.hands[0], [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(s.hands[1], [4, 5, 6, 7, 8, 9]);
  assert.equal(submitPlacement(s, 0, [9, 1, 2]), null);
  assert.equal(submitPlacement(s, 1, [1, 4, 5]), null);
  s = playRound(s, [6, 5, 4], [4, 5, 6]);
  s = playRound(s, [1, 2, 3], [7, 8, 9]);
  assert.equal(s.step, "battle-end");
  assert.deepEqual(s.hands, [[], []]);
  const n = nextBattle(s);
  assert.ok(n);
  assert.equal(n.battle, 1);
  assert.equal(n.round, 0);
  assert.deepEqual(n.hands[0], [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(n.revealed, [[], []]);
}

// 確定した置き方は、相手が置き終えるまで表にならない。2回確定はできない
{
  const s = submitPlacement(createThreeFields(), 1, [4, 5, 6]);
  assert.ok(s);
  assert.equal(s.round, 0);
  assert.deepEqual(s.revealed, [[], []]);
  assert.deepEqual(s.hands[1], [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(submitPlacement(s, 1, [1, 2, 3]), null);
  // 公開情報には伏せた札が含まれない
  const view = publicView(s, 0);
  assert.equal("pending" in view, false);
  assert.deepEqual(publicView(s, 0), publicView(createThreeFields(), 0));
  assert.equal(JSON.stringify(view).includes("pending"), false);
}

// 場ごとの合計：同点の場はどちらのものでもない
{
  assert.deepEqual(fieldOwners([10, 15, 20], [10, 14, 21]), [null, 0, 1]);
}

// 2場取れば勝ち。1勝1敗1分け・全部同点・1勝2分けの扱い
{
  assert.equal(battleWinner([0, 0, 1]), 0);
  assert.equal(battleWinner([1, null, 1]), 1);
  assert.equal(battleWinner([0, 1, null]), null);
  assert.equal(battleWinner([null, null, null]), null);
  assert.equal(battleWinner([0, null, null]), null);
}

// 1戦の決着：合計 45 を3場に配る
{
  // 左 9+8+7=24 / 中 6+5+4=15 / 右 1+2+3=6 と、左 1+2+3 / 中 7+8+9 / 右 4+5+6
  const r = resolveBattle(
    [
      [9, 6, 1],
      [8, 5, 2],
      [7, 4, 3],
    ],
    [
      [1, 7, 4],
      [2, 8, 5],
      [3, 9, 6],
    ]
  );
  assert.deepEqual(r.totals, [
    [24, 15, 6],
    [6, 24, 15],
  ]);
  assert.deepEqual(r.fieldOwners, [0, 1, 1]);
  assert.equal(r.winner, 1);

  // 同じ置き方なら全部同点で引き分け
  const same: Placement[] = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
  ];
  const tie = resolveBattle(same, same);
  assert.deepEqual(tie.fieldOwners, [null, null, null]);
  assert.equal(tie.winner, null);
}

// 3戦の勝ち数。同数なら引き分け。2勝しても3戦目まで行う
{
  assert.equal(matchWinner([result(0), result(1), result(null)]), null);
  assert.equal(matchWinner([result(null), result(null), result(null)]), null);
  assert.equal(matchWinner([result(0), result(null), result(null)]), 0);
  assert.equal(matchWinner([result(1), result(1), result(0)]), 1);
  assert.deepEqual(battleWins([result(1), result(1), result(0)]), [1, 2]);

  const win0: Placement[] = [
    [9, 8, 1],
    [7, 6, 2],
    [5, 4, 3],
  ];
  const lose1: Placement[] = [
    [1, 2, 9],
    [3, 4, 8],
    [5, 6, 7],
  ];
  let s = createThreeFields();
  for (let b = 0; b < BATTLES_PER_MATCH; b++) {
    s = playBattle(s, win0, lose1);
    if (b < BATTLES_PER_MATCH - 1) {
      assert.equal(s.step, "battle-end");
      s = nextBattle(s)!;
    }
  }
  assert.equal(s.step, "over");
  assert.equal(s.results.length, 3);
  assert.equal(matchWinner(s.results), 0);
  assert.equal(nextBattle(s), null);
  assert.equal(submitPlacement(s, 0, [1, 2, 3]), null);
}

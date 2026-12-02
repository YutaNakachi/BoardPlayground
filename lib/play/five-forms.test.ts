import assert from "node:assert/strict";
import {
  FORM_CARDS,
  GOTE_TEMPLE,
  LIMIT,
  SENTE_TEMPLE,
  SIZE,
  applyFiveFormsMove,
  boardDelta,
  dealFiveForms,
  destinationsFor,
  displayedFormOffsets,
  fiveFormsMoves,
  getFormCard,
  hasAnyPlayMove,
  initialFiveForms,
  playMovesForCard,
  type Cell,
  type FiveFormsState,
  type Move,
} from "./five-forms";

function fixedRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const value = values[Math.min(i, values.length - 1)]!;
    i += 1;
    return value;
  };
}

/** Fisher-Yates(16) が 15 回 + 開始側コイン 1 回 */
function dealRng(aStarts: boolean): () => number {
  return fixedRng([...Array(15).fill(0), aStarts ? 0.1 : 0.9]);
}

function boardWith(
  pieces: { index: number; player: 0 | 1; kind: "master" | "student" }[],
  rest: Partial<FiveFormsState> = {}
): FiveFormsState {
  const board: Cell[] = Array.from({ length: SIZE * SIZE }, () => null);
  for (const piece of pieces) board[piece.index] = { player: piece.player, kind: piece.kind };
  return {
    board,
    hands: rest.hands ?? [["thrust", "storm"], ["leap", "bound"]],
    shared: rest.shared ?? "cross",
    current: rest.current ?? 0,
    starter: rest.starter ?? 0,
    ply: rest.ply ?? 0,
    result: rest.result ?? null,
  };
}

// 選択中の手札と、手番側の型で表示する場札は同じ変換を使う。
for (const player of [0, 1] as const) {
  for (const { id } of FORM_CARDS) {
    const origin = 12;
    const state = boardWith([{ index: origin, player, kind: "master" }], {
      current: player,
      hands: [[id, "storm"], [id, "bound"]],
    });
    for (const boardFlipped of [false, true]) {
      const displayIndex = (index: number) => boardFlipped ? SIZE * SIZE - 1 - index : index;
      const expected = destinationsFor(state, 0, origin).map(displayIndex);
      const from = displayIndex(origin);
      const shown = displayedFormOffsets(id, player, boardFlipped).map(
        ({ dx, dy }) => from + dy * SIZE + dx
      );
      assert.deepEqual(new Set(shown), new Set(expected), `${id}, ${player}, ${boardFlipped}`);
    }
  }
}

assert.equal(FORM_CARDS.length, 16);
assert.equal(new Set(FORM_CARDS.map((c) => c.id)).size, 16);
assert.equal(new Set(FORM_CARDS.map((c) => c.name)).size, 16);
for (const card of FORM_CARDS) {
  assert.ok(card.name.length === 1);
  assert.ok(card.moves.length >= 2 && card.moves.length <= 4);
  for (const { dx, dy } of card.moves) {
    assert.ok(Math.abs(dx) + Math.abs(dy) >= 1);
    assert.ok(Math.abs(dx) <= 2 && Math.abs(dy) <= 2);
  }
}

const deal = dealFiveForms(dealRng(true));
assert.equal(deal.hands[0].length, 2);
assert.equal(deal.hands[1].length, 2);
assert.ok(deal.shared);
assert.equal(new Set([...deal.hands[0], ...deal.hands[1], deal.shared]).size, 5);
assert.equal(deal.starter, 0);

// 開始側コインがどちらでも、開始席は下側の先手(0)。手札ペアだけ入れ替わる
const dealA = dealFiveForms(dealRng(true));
const dealB = dealFiveForms(dealRng(false));
assert.equal(dealA.starter, 0);
assert.equal(dealB.starter, 0);
assert.equal(dealA.shared, dealB.shared);
assert.deepEqual(dealA.hands[0], dealB.hands[1]);
assert.deepEqual(dealA.hands[1], dealB.hands[0]);
for (let n = 0; n < 20; n++) {
  const randomDeal = dealFiveForms();
  assert.equal(randomDeal.starter, 0);
  const started = initialFiveForms(randomDeal);
  assert.equal(started.current, 0);
  assert.equal(started.starter, 0);
  assert.equal(started.board[SENTE_TEMPLE]?.player, 0);
  assert.equal(started.board[GOTE_TEMPLE]?.player, 1);
}

// deal.starter が 1 でも初期化では先手(0)から開始する
const opening = initialFiveForms({
  hands: [["thrust", "storm"], ["leap", "bound"]],
  shared: "cross",
  starter: 1,
});
assert.equal(opening.board.length, SIZE * SIZE);
assert.equal(opening.current, 0);
assert.equal(opening.starter, 0);
assert.equal(opening.board[SENTE_TEMPLE]?.kind, "master");
assert.equal(opening.board[SENTE_TEMPLE]?.player, 0);
assert.equal(opening.board[GOTE_TEMPLE]?.kind, "master");
assert.equal(opening.board[GOTE_TEMPLE]?.player, 1);
assert.equal(opening.board[SIZE * (SIZE - 1)]?.kind, "student");
assert.equal(opening.board[SIZE * (SIZE - 1)]?.player, 0);
assert.equal(opening.board[0]?.player, 1);

assert.deepEqual(boardDelta(0, { dx: 1, dy: -1 }), { dx: 1, dy: -1 });
assert.deepEqual(boardDelta(1, { dx: 1, dy: -1 }), { dx: -1, dy: 1 });

const thrustFromMaster = destinationsFor(opening, 0, SENTE_TEMPLE);
assert.ok(thrustFromMaster.includes(2 * SIZE + 2));
assert.ok(!thrustFromMaster.includes(SENTE_TEMPLE + SIZE));

assert.equal(
  applyFiveFormsMove(opening, {
    type: "play",
    cardIndex: 0,
    from: SENTE_TEMPLE,
    to: SENTE_TEMPLE - 1,
  }),
  opening
);

const moved = applyFiveFormsMove(opening, {
  type: "play",
  cardIndex: 0,
  from: SENTE_TEMPLE,
  to: 2 * SIZE + 2,
});
assert.notEqual(moved, opening);
assert.equal(moved.board[SENTE_TEMPLE], null);
assert.equal(moved.board[2 * SIZE + 2]?.kind, "master");
assert.equal(moved.board[2 * SIZE + 2]?.player, 0);
assert.equal(moved.hands[0][0], "cross");
assert.equal(moved.shared, "thrust");
assert.equal(moved.hands[0][1], "storm");
assert.equal(moved.current, 1);
assert.equal(moved.ply, 1);
assert.equal(moved.result, null);

const goteState = boardWith(
  [
    { index: GOTE_TEMPLE, player: 1, kind: "master" },
    { index: SENTE_TEMPLE, player: 0, kind: "master" },
  ],
  { hands: [["storm", "cross"], ["thrust", "leap"]], shared: "bound", current: 1 }
);
const goteThrust = destinationsFor(goteState, 0, GOTE_TEMPLE);
assert.ok(goteThrust.includes(2 * SIZE + 2));

const captureState = boardWith(
  [
    { index: 12, player: 0, kind: "student" },
    { index: 11, player: 1, kind: "master" },
    { index: SENTE_TEMPLE, player: 0, kind: "master" },
    { index: GOTE_TEMPLE, player: 1, kind: "student" },
  ],
  { hands: [["impact", "storm"], ["leap", "bound"]], current: 0 }
);
assert.ok(destinationsFor(captureState, 0, 12).includes(11));
const captured = applyFiveFormsMove(captureState, {
  type: "play",
  cardIndex: 0,
  from: 12,
  to: 11,
});
assert.deepEqual(captured.result, { winner: 0, reason: "capture" });
assert.equal(captured.board[11]?.player, 0);
assert.equal(fiveFormsMoves(captured).length, 0);

const templeState = boardWith(
  [
    { index: 2 * SIZE + 2, player: 0, kind: "master" },
    { index: 0, player: 1, kind: "student" },
    { index: 4, player: 1, kind: "student" },
    { index: GOTE_TEMPLE + SIZE + 1, player: 1, kind: "master" },
  ],
  { hands: [["thrust", "storm"], ["leap", "bound"]], current: 0 }
);
assert.ok(destinationsFor(templeState, 0, 2 * SIZE + 2).includes(GOTE_TEMPLE));
const templeWin = applyFiveFormsMove(templeState, {
  type: "play",
  cardIndex: 0,
  from: 2 * SIZE + 2,
  to: GOTE_TEMPLE,
});
assert.deepEqual(templeWin.result, { winner: 0, reason: "temple" });

const studentGate = boardWith(
  [
    { index: 2 * SIZE + 2, player: 0, kind: "student" },
    { index: SENTE_TEMPLE, player: 0, kind: "master" },
    { index: GOTE_TEMPLE + 1, player: 1, kind: "master" },
  ],
  { hands: [["thrust", "storm"], ["leap", "bound"]], current: 0 }
);
const studentEntered = applyFiveFormsMove(studentGate, {
  type: "play",
  cardIndex: 0,
  from: 2 * SIZE + 2,
  to: GOTE_TEMPLE,
});
assert.equal(studentEntered.result, null);
assert.equal(studentEntered.board[GOTE_TEMPLE]?.kind, "student");

// 躍: (2,0)(1,-1)(-1,1) — 右下隅の師範からはすべて盤外（テスト用に同一札2枚）
const passOnly = boardWith(
  [{ index: 24, player: 0, kind: "master" }, { index: 0, player: 1, kind: "master" }],
  {
    hands: [["bound", "bound"], ["leap", "cross"]],
    shared: "storm",
    current: 0,
  }
);
assert.equal(playMovesForCard(passOnly, 0).length, 0);
assert.equal(hasAnyPlayMove(passOnly), false);
assert.deepEqual(fiveFormsMoves(passOnly), [
  { type: "pass", cardIndex: 0 },
  { type: "pass", cardIndex: 1 },
]);
const passed = applyFiveFormsMove(passOnly, { type: "pass", cardIndex: 0 });
assert.equal(passed.shared, "bound");
assert.equal(passed.hands[0][0], "storm");
assert.equal(passed.current, 1);
assert.equal(passed.board[24]?.kind, "master");
assert.equal(passed.result, null);

assert.equal(applyFiveFormsMove(opening, { type: "pass", cardIndex: 0 }), opening);

const nearLimit = { ...opening, ply: LIMIT - 1 };
const drawn = applyFiveFormsMove(nearLimit, {
  type: "play",
  cardIndex: 0,
  from: SENTE_TEMPLE,
  to: 2 * SIZE + 2,
});
assert.equal(drawn.ply, LIMIT);
assert.deepEqual(drawn.result, { winner: null, reason: "limit" });

assert.equal(getFormCard("fang").name, "牙");

const takeStudent = boardWith(
  [
    { index: 12, player: 0, kind: "student" },
    { index: 11, player: 1, kind: "student" },
    { index: 13, player: 0, kind: "student" },
    { index: SENTE_TEMPLE, player: 0, kind: "master" },
    { index: GOTE_TEMPLE, player: 1, kind: "master" },
  ],
  { hands: [["impact", "storm"], ["leap", "bound"]], current: 0 }
);
assert.ok(destinationsFor(takeStudent, 0, 12).includes(11));
assert.ok(!destinationsFor(takeStudent, 0, 12).includes(13));
const afterTake = applyFiveFormsMove(takeStudent, {
  type: "play",
  cardIndex: 0,
  from: 12,
  to: 11,
});
assert.equal(afterTake.board[11]?.player, 0);
assert.equal(afterTake.result, null);

for (const card of FORM_CARDS) {
  const state = boardWith(
    [
      { index: 12, player: 0, kind: "master" },
      { index: 0, player: 1, kind: "master" },
    ],
    { hands: [[card.id, "storm"], ["leap", "bound"]], current: 0 }
  );
  assert.ok(playMovesForCard(state, 0).length > 0, `${card.id} should have a move from center`);
}

const badMoves: Move[] = [
  { type: "play", cardIndex: 1, from: 0, to: 1 },
  { type: "play", cardIndex: 0, from: SENTE_TEMPLE, to: SENTE_TEMPLE },
  { type: "pass", cardIndex: 1 },
];
for (const move of badMoves) {
  assert.equal(applyFiveFormsMove(opening, move), opening);
}

// 後手の門入り（突の前方2マス。後手は下方向へ進む）
const goteTemple = boardWith(
  [
    { index: 2 * SIZE + 2, player: 1, kind: "master" },
    { index: GOTE_TEMPLE, player: 0, kind: "student" },
    { index: SENTE_TEMPLE - 1, player: 0, kind: "master" },
  ],
  { hands: [["storm", "cross"], ["thrust", "leap"]], current: 1 }
);
assert.ok(destinationsFor(goteTemple, 0, 2 * SIZE + 2).includes(SENTE_TEMPLE));
assert.deepEqual(
  applyFiveFormsMove(goteTemple, {
    type: "play",
    cardIndex: 0,
    from: 2 * SIZE + 2,
    to: SENTE_TEMPLE,
  }).result,
  { winner: 1, reason: "temple" }
);

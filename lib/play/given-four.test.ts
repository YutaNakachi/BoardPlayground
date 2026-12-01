import assert from "node:assert/strict";
import {
  applyGivenFourMove,
  findWinningLine,
  givenFourMoves,
  initialGivenFour,
  pieceGivesImmediateWin,
  pieceTraits,
  placementWins,
  sharedTraits,
  type GivenFourState,
  type PieceId,
} from "./given-four";
import { chooseMove } from "./given-four/ai";

function withBoard(
  pieces: Array<[number, PieceId]>,
  extra: Partial<GivenFourState> = {}
): GivenFourState {
  const state = initialGivenFour({
    squareWins: extra.squareWins,
    firstPlayer: extra.current,
  });
  const used = new Set(pieces.map(([, id]) => id));
  for (const [index, id] of pieces) state.board[index] = id;
  state.pool = state.pool.filter((id) => !used.has(id));
  Object.assign(state, extra);
  return state;
}

// 16 駒・4 性質
assert.equal(pieceTraits(0).shade, 0);
assert.equal(pieceTraits(0).height, 0);
assert.equal(pieceTraits(0).shape, 0);
assert.equal(pieceTraits(0).top, 0);
assert.equal(pieceTraits(15).shade, 1);
assert.equal(pieceTraits(15).height, 1);
assert.equal(pieceTraits(15).shape, 1);
assert.equal(pieceTraits(15).top, 1);
assert.deepEqual(sharedTraits([0, 2, 4, 6]), ["shade", "top"]);

const opening = initialGivenFour();
assert.equal(opening.phase, "give");
assert.equal(opening.holding, null);
assert.equal(opening.pool.length, 16);
assert.equal(givenFourMoves(opening).length, 16);
assert.equal(applyGivenFourMove(opening, { type: "place", index: 0 }), opening);

const afterGive = applyGivenFourMove(opening, { type: "give", piece: 3 });
assert.equal(afterGive.phase, "place");
assert.equal(afterGive.holding, 3);
assert.equal(afterGive.current, 1);
assert.equal(afterGive.pool.length, 15);
assert.equal(givenFourMoves(afterGive).length, 16);

const afterPlace = applyGivenFourMove(afterGive, { type: "place", index: 0 });
assert.equal(afterPlace.board[0], 3);
assert.equal(afterPlace.phase, "give");
assert.equal(afterPlace.holding, null);
assert.equal(afterPlace.current, 1);
assert.equal(afterPlace.ply, 1);

// 非法：存在しない駒・埋まっているマス
assert.equal(applyGivenFourMove(opening, { type: "give", piece: 99 }), opening);
assert.equal(
  applyGivenFourMove(afterPlace, { type: "place", index: 0 }),
  afterPlace
);

// 横一列で「明るい」共有（shade=0 の駒：偶数）
{
  const state = withBoard(
    [
      [0, 0],
      [1, 2],
      [2, 4],
    ],
    { phase: "place", holding: 6, current: 0, ply: 3 }
  );
  const won = applyGivenFourMove(state, { type: "place", index: 3 });
  assert.equal(won.result?.kind, "win");
  if (won.result?.kind === "win") {
    assert.equal(won.result.winner, 0);
    assert.deepEqual([...won.result.line.cells], [0, 1, 2, 3]);
    assert.ok(won.result.line.shared.includes("shade"));
  }
}

// 斜め
{
  const state = withBoard(
    [
      [0, 1],
      [5, 3],
      [10, 5],
    ],
    { phase: "place", holding: 7, current: 1, ply: 3 }
  );
  // shade=1 の駒で主対角
  const won = applyGivenFourMove(state, { type: "place", index: 15 });
  assert.equal(won.result?.kind, "win");
  if (won.result?.kind === "win") {
    assert.equal(won.result.winner, 1);
    assert.deepEqual([...won.result.line.cells], [0, 5, 10, 15]);
  }
}

// 2×2 は既定オフ
{
  const state = withBoard(
    [
      [0, 0],
      [1, 2],
      [4, 4],
    ],
    { phase: "place", holding: 6, current: 0, ply: 3, squareWins: false }
  );
  const next = applyGivenFourMove(state, { type: "place", index: 5 });
  assert.equal(next.result, null);
  assert.equal(findWinningLine(next.board, false), null);
  assert.ok(findWinningLine(next.board, true));
}

// 2×2 上級ルールで勝ち
{
  const state = withBoard(
    [
      [0, 0],
      [1, 2],
      [4, 4],
    ],
    { phase: "place", holding: 6, current: 0, ply: 3, squareWins: true }
  );
  const won = applyGivenFourMove(state, { type: "place", index: 5 });
  assert.equal(won.result?.kind, "win");
}

// 引き分け：全マス埋まっても性質共有の4並びがなければ draw
{
  const full: PieceId[] = [1, 11, 7, 6, 2, 14, 4, 9, 15, 0, 8, 10, 13, 3, 5, 12];
  assert.equal(findWinningLine(full, false), null);
  const last = full[15]!;
  const board = full.slice(0, 15) as (PieceId | null)[];
  board.push(null);
  assert.equal(placementWins(board, 15, last, false), false);
  const state = withBoard(
    full.slice(0, 15).map((id, i) => [i, id] as [number, PieceId]),
    { phase: "place", holding: last, current: 0, ply: 15, pool: [] }
  );
  state.board = board;
  const drawn = applyGivenFourMove(state, { type: "place", index: 15 });
  assert.deepEqual(drawn.result, { kind: "draw" });
}

// 即勝ちを渡せる駒の検出
{
  const state = withBoard(
    [
      [0, 0],
      [1, 2],
      [2, 4],
    ],
    { phase: "give", current: 0, ply: 3 }
  );
  assert.equal(pieceGivesImmediateWin(state.board, 6, false), true);
  // 0,2,4 は shade=0・top=0 を共有 → top=1 かつ shade=1 の駒ならその行では即勝ちにならない
  assert.equal(pieceGivesImmediateWin(state.board, 9, false), false);
}

// CPU 弱：即勝ちの置きを選ぶ
{
  const state = withBoard(
    [
      [0, 0],
      [1, 2],
      [2, 4],
    ],
    { phase: "place", holding: 6, current: 0, ply: 3 }
  );
  const move = chooseMove(state, "easy");
  assert.deepEqual(move, { type: "place", index: 3 });
}

// CPU 普通：即勝ち駒を渡さない（可能なら）
{
  const state = withBoard(
    [
      [0, 0],
      [1, 2],
      [2, 4],
    ],
    { phase: "give", current: 0, ply: 3 }
  );
  const move = chooseMove(state, "normal");
  assert.ok(move && move.type === "give");
  if (move?.type === "give") {
    assert.equal(pieceGivesImmediateWin(state.board, move.piece, false), false);
  }
}

// CPU 普通：配置は中央より「置いたあと安全に渡せる駒が残る」を優先
// 2行2列(index 5)に置くと安全駒0、3行2列(index 9)なら安全駒が残る局面
{
  const state = withBoard(
    [
      [6, 3],
      [7, 11],
      [8, 6],
      [10, 4],
      [11, 10],
    ],
    {
      phase: "place",
      holding: 9,
      current: 0,
      ply: 5,
      pool: [13, 1, 15, 12, 0, 5, 2, 7, 8, 14],
    }
  );
  const afterBad = state.board.slice();
  afterBad[5] = 9;
  const afterGood = state.board.slice();
  afterGood[9] = 9;
  const safeBad = state.pool.filter(
    (p) => !pieceGivesImmediateWin(afterBad, p, false)
  ).length;
  const safeGood = state.pool.filter(
    (p) => !pieceGivesImmediateWin(afterGood, p, false)
  ).length;
  assert.equal(safeBad, 0);
  assert.ok(safeGood >= 3);
  assert.equal(placementWins(state.board, 5, 9, false), false);
  assert.equal(placementWins(state.board, 9, 9, false), false);

  const move = chooseMove(state, "normal");
  assert.deepEqual(move, { type: "place", index: 9 });
}

// firstPlayer オプション
{
  const state = initialGivenFour({ firstPlayer: 1 });
  assert.equal(state.current, 1);
}

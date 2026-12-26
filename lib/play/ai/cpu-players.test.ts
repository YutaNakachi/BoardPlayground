import assert from "node:assert/strict";
import type { CpuDifficulty } from "../cpu/types";
import { applyCheckersMove, checkersIndex, checkersMoves, type Board as CheckersBoard } from "../checkers";
import { drawDotsBoxesEdge, initialDotsBoxes, parseEdgeKey, type DotsBoxesState } from "../dots-and-boxes";
import { emptyGomokuBoard, GOMOKU_SIZE } from "../gomoku";
import { emptyGravityFourBoard, dropGravityFour } from "../gravity-four";
import { declineHexSwap, HEX_SIZE, hexIndex, hexWinner, initialHexState, placeHexStone, type HexState } from "../hex";
import { initialMiniShogiState, miniShogiIndex, miniShogiMoves, type MiniShogiState } from "../mini-shogi";
import { initialMorrisState, type MorrisState } from "../nine-mens-morris";
import { initialReversiBoard, playReversiMove, reversiLegalMoves, reversiNextPlayer, type Player } from "../reversi";
import { chooseCheckersMove } from "./checkers";
import { chooseDotsBoxesMove } from "./dots-and-boxes";
import { chooseGomokuMove } from "./gomoku";
import { chooseGravityFourMove } from "./gravity-four";
import { applyHexCpuChoice, chooseHexMove } from "./hex";
import { chooseMiniShogiMove } from "./mini-shogi";
import { applyMorrisCpuAction, chooseMorrisMove } from "./nine-mens-morris";
import { chooseReversiMove } from "./reversi";

const LEVELS: CpuDifficulty[] = ["easy", "normal", "hard"];
const STRONG: CpuDifficulty[] = ["normal", "hard"];

/** CPU が考える間は画面が止まるので、上限（最長 0.7 秒）を大きく超えないこと */
function timed<T>(label: string, choose: () => T): T {
  const start = performance.now();
  const result = choose();
  const ms = performance.now() - start;
  assert.ok(ms < 1500, `${label} が ${Math.round(ms)}ms かかった`);
  return result;
}

// ── ナイン・メンズ・モリス: 置き終わって駒を動かす番になっても、必ず手を進める
{
  const board: MorrisState["board"] = Array(24).fill(null);
  for (const point of [3, 5, 7, 22]) board[point] = 0;
  for (const point of [1, 9, 12, 18, 23]) board[point] = 1;
  const moving: MorrisState = { ...initialMorrisState(), board, toPlace: [0, 0], current: 0 };
  for (const level of LEVELS) {
    const action = timed(`モリス ${level}`, () => chooseMorrisMove(moving, level, 0))!;
    assert.equal(action.points.length, 2);
    const next = applyMorrisCpuAction(moving, action);
    assert.notDeepEqual(next.board, board, `${level} の駒が動いていない`);
  }
  // 7→4 で 3-4-5 がそろう。今やらないと 1→4 で止められる
  for (const level of STRONG) {
    assert.deepEqual(chooseMorrisMove(moving, level, 0), { points: [7, 4] });
  }
  // 初級どうしで、駒を置く番・動かす番・外す番を通しても止まらない
  let state = initialMorrisState();
  for (let turn = 0; turn < 120 && !state.over; turn++) {
    const next = applyMorrisCpuAction(state, chooseMorrisMove(state, "easy", state.current)!);
    assert.notEqual(next, state);
    assert.ok(next.over || next.current !== state.current || next.removing);
    state = next;
  }
}

// ── 五目並べ
{
  const at = (row: number, col: number) => row * GOMOKU_SIZE + col;
  const board = emptyGomokuBoard();
  for (const col of [3, 4, 5, 6]) board[at(6, col)] = 1;
  board[at(6, 2)] = 0;
  board[at(8, 3)] = 0;
  board[at(9, 8)] = 0;
  for (const level of LEVELS) assert.equal(chooseGomokuMove(board, 1, level, 1), at(6, 7));
  for (const level of STRONG) assert.equal(chooseGomokuMove(board, 0, level, 0), at(6, 7));
  // 両端の空いた3つは、放っておくと負ける
  const three = emptyGomokuBoard();
  for (const col of [5, 6, 7]) three[at(6, col)] = 0;
  three[at(3, 3)] = 1;
  three[at(9, 9)] = 1;
  for (const level of STRONG) {
    const reply = timed(`五目並べ ${level}`, () => chooseGomokuMove(three, 1, level, 1))!;
    assert.ok([at(6, 3), at(6, 4), at(6, 8), at(6, 9)].includes(reply), `${level}: ${reply}`);
  }
}

// ── 重力四目: 相手の番には相手の石、自分の番には自分の石を落として読む
{
  const after = (cols: number[]) =>
    cols.reduce((board, col, i) => dropGravityFour(board, col, (i % 2) as Player)!, emptyGravityFourBoard());
  for (const level of LEVELS) assert.equal(chooseGravityFourMove(after([0, 6, 0, 6, 0, 5]), 0, level, 0), 0);
  for (const level of STRONG) {
    assert.equal(chooseGravityFourMove(after([0, 6, 0, 6, 0]), 1, level, 1), 0);
    // 下段の真ん中に2つ並ぶと、次に両端の空いた3つを作られて負ける
    const reply = timed(`重力四目 ${level}`, () => chooseGravityFourMove(after([3, 3, 2]), 1, level, 1))!;
    assert.ok([1, 4].includes(reply), `${level}: ${reply}`);
  }
}

// ── リバーシ: 時間内に打つ。角が取れるなら取る
{
  let board = initialReversiBoard();
  let player: Player = 0;
  for (let i = 0; i < 20; i++) {
    board = playReversiMove(board, reversiLegalMoves(board, player)[0]!, player)!;
    player = reversiNextPlayer(board, player)!;
  }
  for (const level of LEVELS) {
    const move = timed(`リバーシ ${level}`, () => chooseReversiMove(board, player, level, player))!;
    assert.ok(reversiLegalMoves(board, player).includes(move));
  }
  const corner = initialReversiBoard();
  corner[1] = 1;
  corner[2] = 0;
  // 上級は、相手に取られない角なら後回しにすることがある
  assert.equal(chooseReversiMove(corner, 0, "normal", 0), 0);
}

// ── ミニ将棋: 歩より飛車を取る
{
  const start = initialMiniShogiState();
  const board: MiniShogiState["board"] = Array(25).fill(null);
  board[miniShogiIndex(4, 0)] = { type: "K", player: 0, promoted: false };
  board[miniShogiIndex(0, 4)] = { type: "K", player: 1, promoted: false };
  board[miniShogiIndex(2, 2)] = { type: "G", player: 0, promoted: false };
  board[miniShogiIndex(1, 1)] = { type: "P", player: 1, promoted: false };
  board[miniShogiIndex(1, 2)] = { type: "R", player: 1, promoted: false };
  const state: MiniShogiState = { ...start, board, positionCounts: {} };
  for (const level of STRONG) {
    const move = chooseMiniShogiMove(state, level, 0);
    assert.ok(move?.kind === "move" && move.to === miniShogiIndex(1, 2), JSON.stringify(move));
  }
  for (const level of LEVELS) {
    const move = timed(`ミニ将棋 ${level}`, () => chooseMiniShogiMove(start, level, 0))!;
    assert.ok(miniShogiMoves(start).some((legal) => JSON.stringify(legal) === JSON.stringify(move)));
  }
}

// ── チェッカー: 相手の駒をなくせる手を選び、続けて取る
{
  const board: CheckersBoard = Array(64).fill(null);
  board[checkersIndex(6, 1)] = { player: 0, king: false };
  board[checkersIndex(5, 2)] = { player: 1, king: false };
  board[checkersIndex(5, 0)] = { player: 1, king: false };
  board[checkersIndex(3, 4)] = { player: 1, king: false };
  const move = chooseCheckersMove(board, 0, null, "hard", 0)!;
  const { board: next, continueFrom } = applyCheckersMove(board, move);
  assert.equal(continueFrom, checkersIndex(4, 3));
  assert.equal(chooseCheckersMove(next, 0, continueFrom, "hard", 0)?.capture, checkersIndex(3, 4));
  assert.equal(checkersMoves(next, 0, continueFrom).length, 1);
}

// ── ヘックス: あと1マスでつながるなら打つ。相手のあと1マスは止める
{
  const board: HexState["board"] = Array(HEX_SIZE * HEX_SIZE).fill(null);
  for (let row = 0; row < HEX_SIZE; row++) if (row !== 5) board[hexIndex(row, 4)] = 0;
  // (5,4) のほかに (4,5) と (5,5)… と遠回りする道は青でふさぐ
  board[hexIndex(5, 5)] = 1;
  board[hexIndex(5, 3)] = 1;
  const state: HexState = { ...initialHexState(), board, firstMoveIndex: 0 };
  for (const level of LEVELS) {
    const won = applyHexCpuChoice(state, chooseHexMove(state, level, 0)!)!;
    assert.equal(hexWinner(won.board), 0, level);
  }
  for (const level of STRONG) {
    assert.equal(chooseHexMove({ ...state, current: 1 }, level, 1), hexIndex(5, 4), level);
  }
  // 中央の石はスワップで取り、端の石は取らない。取ったら次は先手の番
  const center = placeHexStone(initialHexState(), hexIndex(5, 5))!.next;
  const swapped = applyHexCpuChoice(center, chooseHexMove(center, "normal", 1)!)!;
  assert.equal(swapped.board[hexIndex(5, 5)], swapped.playerStone[1]);
  assert.equal(swapped.current, 0);
  const side = placeHexStone(initialHexState(), hexIndex(5, 0))!.next;
  assert.equal(chooseHexMove(side, "normal", 1), "decline-swap");
  // CPU が先手なら、自分がスワップしたくなる場所には打たない
  for (let i = 0; i < 20; i++) {
    const first = applyHexCpuChoice(initialHexState(), chooseHexMove(initialHexState(), "hard", 0)!)!;
    assert.equal(chooseHexMove(first, "hard", 1), "decline-swap");
  }
  const opened = declineHexSwap(placeHexStone(initialHexState(), hexIndex(5, 5))!.next);
  timed("ヘックス hard", () => chooseHexMove(opened, "hard", 1));
}

// ── ドット・アンド・ボックス
{
  const draw = (state: DotsBoxesState, keys: string[]) =>
    keys.reduce((now, key) => drawDotsBoxesEdge(now, parseEdgeKey(key))!, state);
  // 左上の箱は線が2本。3本目を引くと相手に取られる
  const two = { ...draw(initialDotsBoxes(3), ["h:0:0", "v:0:0"]), current: 0 as const };
  for (const level of STRONG) {
    for (let i = 0; i < (level === "hard" ? 2 : 30); i++) {
      const next = drawDotsBoxesEdge(two, timed(`ドット ${level}`, () => chooseDotsBoxesMove(two, level, 0))!)!;
      assert.ok(!["h:1:0", "v:0:1"].some((key) => next.edgeOwners[key] !== undefined), level);
    }
  }
  // 3本引かれた箱は取る
  const three = { ...draw(two, ["h:1:0"]), current: 1 as const };
  for (const level of LEVELS) {
    const next = drawDotsBoxesEdge(three, chooseDotsBoxesMove(three, level, 1)!)!;
    assert.equal(next.scores[1], 1, level);
  }
  // 横1列3箱の道が3本残った終盤。上級は2箱を残して番を渡し、次の列も受け取る
  const walls = [0, 1, 2, 3].flatMap((row) => [0, 1, 2].map((col) => `h:${row}:${col}`));
  const chains = { ...draw(initialDotsBoxes(3), [...walls, "v:0:0"]), current: 0 as const, scores: [0, 0] as [number, number] };
  let state: DotsBoxesState = chains;
  const played: string[] = [];
  while (!state.over) {
    const edge = chooseDotsBoxesMove(state, state.current === 0 ? "hard" : "normal", state.current)!;
    played.push(`${state.current}:${edge.kind}${edge.row}${edge.col}`);
    state = drawDotsBoxesEdge(state, edge)!;
  }
  assert.ok(state.scores[0] >= 5, `上級が ${state.scores.join("-")}: ${played.join(" ")}`);
}

console.log("cpu-players tests passed");

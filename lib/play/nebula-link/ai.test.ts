import assert from "node:assert/strict";
import {
  NEBULA_SIZE,
  applyNebulaPass,
  applyNebulaPlace,
  applyNebulaSpinRoulette,
  initialNebulaLink,
  nebulaIndex,
  nebulaVictoryPlayer,
  pieceCellsAt,
  type NebulaBoard,
  type NebulaState,
} from "@/lib/play/nebula-link";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { chooseNebulaMove, nebulaEnclosureCost } from "./ai";

function emptyBoard(): NebulaBoard {
  return Array<number | null>(NEBULA_SIZE * NEBULA_SIZE).fill(null);
}

function set(board: NebulaBoard, player: number, cells: [number, number][]) {
  for (const [r, c] of cells) board[nebulaIndex(r, c)] = player;
}

/**
 * 北のホーム辺から星核（10,10）の下を回る壁。底の (13,10) だけ空けておく。
 * (11,9)・(11,11) も置き、(11,10)・(12,10) は自分のマスと辺で接して埋められない形にする。
 */
function northWallWithGap(): NebulaBoard {
  const board = emptyBoard();
  const cells: [number, number][] = [];
  for (let r = 0; r <= 12; r++) cells.push([r, 8], [r, 12]);
  cells.push([12, 9], [12, 11], [11, 9], [11, 11]);
  set(board, 0, cells);
  return board;
}

// 何も置いていない盤では、囲むのに多くのマスが要る
const empty = emptyBoard();
assert.ok(nebulaEnclosureCost(empty, 0, 2) > 15);
assert.equal(nebulaEnclosureCost(empty, 0, 2), nebulaEnclosureCost(empty, 1, 2));

// 壁の隙間が1マスなら残り1。埋めると勝ちで、残り0
const gap = northWallWithGap();
assert.equal(nebulaVictoryPlayer(gap, 2), null);
assert.equal(nebulaEnclosureCost(gap, 0, 2), 1);
const closed = gap.slice();
closed[nebulaIndex(13, 10)] = 0;
assert.equal(nebulaVictoryPlayer(closed, 2), 0);
assert.equal(nebulaEnclosureCost(closed, 0, 2), 0);

// 隙間に相手のマスがあると、その経路は使えず残りが増える
const plugged = gap.slice();
plugged[nebulaIndex(13, 10)] = 1;
assert.ok(nebulaEnclosureCost(plugged, 0, 2) > 1);

function stateWith(board: NebulaBoard, currentPlayer: number, roulette: string[]): NebulaState {
  return { ...initialNebulaLink(2), board, currentPlayer, roulette };
}

const difficulties: CpuDifficulty[] = ["easy", "normal", "hard"];

// 回す前は必ずルーレットを回す
for (const d of difficulties) {
  assert.deepEqual(chooseNebulaMove(initialNebulaLink(2), d, 0), { kind: "spin" });
  assert.equal(chooseNebulaMove(initialNebulaLink(2), d, 1), null);
}

// 自分の隙間を埋めれば勝てるなら、どの難易度でも勝つ
for (const d of difficulties) {
  const state = stateWith(northWallWithGap(), 0, ["domino", "tri", "L3"]);
  const move = chooseNebulaMove(state, d, 0);
  assert.equal(move?.kind, "place");
  if (move?.kind !== "place") continue;
  const next = applyNebulaPlace(state, move.placement);
  assert.ok(next?.gameOver, d);
  assert.deepEqual(next?.winners, [0]);
}

// 相手があと1マスで囲めるとき、普通と強いは隙間をふさぐ
{
  const board = northWallWithGap();
  // 南のホーム辺から (14,11) まで斜めにつながる自分（プレイヤー2）のマス
  const chain: [number, number][] = [];
  for (let i = 0; i <= 6; i++) chain.push([14 + i, 11 + i]);
  set(board, 1, chain);
  for (const d of ["normal", "hard"] as CpuDifficulty[]) {
    const state = stateWith(board, 1, ["domino", "tri", "L3"]);
    const move = chooseNebulaMove(state, d, 1);
    assert.equal(move?.kind, "place");
    if (move?.kind !== "place") continue;
    const p = move.placement;
    const covered = pieceCellsAt(p.pieceId, p.rotation, p.anchorRow, p.anchorCol).some(
      ({ row, col }) => row === 13 && col === 10
    );
    assert.ok(covered, `${d} should block the gap`);
  }
}

// 置ける形がなければパスする
{
  const board = emptyBoard();
  // プレイヤー2の南辺をすべて相手のマスで埋め、初手を置けなくする
  for (let c = 0; c < NEBULA_SIZE; c++) board[nebulaIndex(NEBULA_SIZE - 1, c)] = 0;
  const state = stateWith(board, 1, ["domino", "tri", "L3"]);
  assert.deepEqual(chooseNebulaMove(state, "hard", 1), { kind: "pass" });
}

/** CPU どうしで1局。勝者（引き分けは -1）と手番数を返す */
function playOut(a: CpuDifficulty, b: CpuDifficulty): { winner: number; turns: number } {
  let state = initialNebulaLink(2);
  let turns = 0;
  while (!state.gameOver && turns < 400) {
    const seat = state.currentPlayer;
    const move = chooseNebulaMove(state, seat === 0 ? a : b, seat);
    assert.ok(move);
    let next: NebulaState | null = null;
    if (move.kind === "spin") next = applyNebulaSpinRoulette(state);
    else if (move.kind === "pass") next = applyNebulaPass(state);
    else {
      next = applyNebulaPlace(state, move.placement);
      turns += 1;
    }
    assert.ok(next, `illegal ${move.kind}`);
    state = next;
  }
  assert.ok(state.gameOver, "game should finish");
  return { winner: state.isDraw ? -1 : state.winners[0]!, turns };
}

// 強いは弱いに勝ち越す（先手・後手を入れ替えて数える）
let hardWins = 0;
let games = 0;
const started = Date.now();
for (let i = 0; i < 4; i++) {
  const first = playOut("hard", "easy");
  if (first.winner === 0) hardWins += 1;
  const second = playOut("easy", "hard");
  if (second.winner === 1) hardWins += 1;
  games += 2;
}
assert.ok(hardWins >= games * 0.75, `hard won ${hardWins}/${games}`);
// 1手あたりの思考は十分に速い（全体で数十秒以内）
assert.ok(Date.now() - started < 60_000);

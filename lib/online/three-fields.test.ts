import assert from "node:assert/strict";
import { parseMoveRequest } from "./move-request";
import { validateGameOptions } from "./game-options";
import {
  applyThreeFieldsOnlineMove,
  initialThreeFieldsOnline,
  type ThreeFieldsOnlineState,
} from "./move-adapters/three-fields";
import { createInitialState, type MovePayload } from "./moves";
import { resolveMaxPlayers } from "./player-count";
import { projectGameStateForSeat } from "./project-state";
import { canWatchGame } from "./room-invite";
import { acceptSimultaneousMoveVersion } from "./secret-move";
import { isOnlineSecretGame } from "./secret-games";
import { isOnlineGame } from "./types";
import { matchWinner, type Placement } from "@/lib/play/three-fields";

// room_state と room_secrets を JSON で保存し直しても続行できること。
let { state, secrets } = JSON.parse(JSON.stringify(initialThreeFieldsOnline())) as ReturnType<typeof initialThreeFieldsOnline>;
const place = (placement: unknown): MovePayload => ({ type: "three-fields-place", placement } as MovePayload);
const project = (seat: number) => projectGameStateForSeat("three-fields", state, secrets, seat) as ThreeFieldsOnlineState;
const apply = (seat: number, move: MovePayload) => applyThreeFieldsOnlineMove(state, secrets, seat, move);
function send(seat: number, placement: Placement) {
  const parsed = parseMoveRequest({ move: place(placement), expectedVersion: 0 });
  assert.ok(parsed);
  const next = apply(seat, parsed.move);
  if ("error" in next) throw new Error(next.error);
  ({ state, secrets } = JSON.parse(JSON.stringify(next)));
}

assert.ok(isOnlineGame("three-fields") && isOnlineSecretGame("three-fields"));
assert.equal(canWatchGame("three-fields"), false);
assert.equal(resolveMaxPlayers("three-fields", {}), 2);
assert.deepEqual(validateGameOptions("three-fields", {}), {});
assert.equal(validateGameOptions("three-fields", { playerCount: 3 }), null);
assert.deepEqual(createInitialState("three-fields"), state);
assert.equal(state.phase, "playing");
assert.deepEqual(state.committedReady, [false, false]);
assert.deepEqual(project(0), state);

// 不正な入力（形式は move-request、中身は adapter で拒否）
for (const bad of [[1, 2], [1, 2, 3, 4], [1, "2", 3], [1, 2, 3.5], null, "123"]) {
  assert.equal(parseMoveRequest({ move: place(bad) }), null, JSON.stringify(bad));
  assert.ok("error" in apply(0, place(bad)), JSON.stringify(bad));
}
for (const bad of [[1, 1, 2], [0, 1, 2], [1, 2, 10], [-1, 2, 3]]) {
  assert.ok(parseMoveRequest({ move: place(bad) }), JSON.stringify(bad));
  assert.ok("error" in apply(0, place(bad)), JSON.stringify(bad));
}
assert.ok("error" in apply(0, { type: "jirai-hand", hand: "rock" }));
assert.ok("error" in apply(2, place([1, 2, 3])));
assert.ok("error" in apply(-1, place([1, 2, 3])));

// 片方だけ確定：相手の札はどこにも出ない
const before = structuredClone(state);
send(1, [9, 1, 5]);
assert.deepEqual(state.committedReady, [false, true]);
assert.deepEqual(state.revealed, before.revealed);
assert.deepEqual(state.hands, before.hands);
assert.ok(!("pending" in state) && !("myPending" in state));
assert.deepEqual(project(1), { ...state, myPending: [9, 1, 5] });
assert.deepEqual(project(0), state);
assert.deepEqual(project(-1), state);
assert.ok(!JSON.stringify(project(0)).includes("[9,1,5]"));
assert.ok("error" in apply(1, place([2, 3, 4])));
assert.ok(acceptSimultaneousMoveVersion(0, 1, state.committedReady, 0));
assert.ok(!acceptSimultaneousMoveVersion(0, 1, state.committedReady, 1));

// 再接続相当：保存し直した状態から自分の確定済みの置き方が戻る
{
  const reloaded = JSON.parse(JSON.stringify({ state, secrets }));
  const view = projectGameStateForSeat("three-fields", reloaded.state, reloaded.secrets, 1) as ThreeFieldsOnlineState;
  assert.deepEqual(view.myPending, [9, 1, 5]);
}

// 両者そろったら同時に公開
send(0, [8, 2, 4]);
assert.equal(state.round, 1);
assert.deepEqual(state.committedReady, [false, false]);
assert.deepEqual(state.revealed, [[[8, 2, 4]], [[9, 1, 5]]]);
assert.deepEqual(state.hands, [[1, 3, 5, 6, 7, 9], [2, 3, 4, 6, 7, 8]]);
assert.deepEqual(secrets.pending, [null, null]);
assert.deepEqual(project(0), state);
assert.deepEqual(project(1), state);

// 使った札・手元にない札は置けない
assert.ok("error" in apply(0, place([8, 3, 5])));
assert.ok("error" in apply(1, place([9, 2, 3])));

send(0, [9, 7, 1]);
send(1, [8, 7, 2]);
send(0, [6, 5, 3]);
assert.deepEqual(project(0).myPending, [6, 5, 3]);
send(1, [6, 4, 3]);
// 第1戦の決着：自動で第2戦へ進み、直前の戦の公開札と結果が残る
assert.equal(state.battle, 1);
assert.equal(state.round, 0);
assert.equal(state.phase, "playing");
assert.deepEqual(state.hands, [[1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 5, 6, 7, 8, 9]]);
assert.deepEqual(state.revealed, [[], []]);
assert.deepEqual(state.lastBattle, {
  battle: 0,
  revealed: [[[8, 2, 4], [9, 7, 1], [6, 5, 3]], [[9, 1, 5], [8, 7, 2], [6, 4, 3]]],
});
assert.deepEqual(state.results, [{ totals: [[23, 14, 8], [23, 12, 10]], fieldOwners: [null, 0, 1], winner: null }]);

function playBattle(rows0: Placement[], rows1: Placement[]) {
  for (let r = 0; r < 3; r++) {
    send(1, rows1[r]!);
    send(0, rows0[r]!);
  }
}
const strong: Placement[] = [[9, 8, 1], [7, 6, 2], [5, 4, 3]];
const spread: Placement[] = [[1, 2, 9], [3, 4, 8], [5, 6, 7]];

// 第2戦で片方だけ確定：前戦の公開札は変わらず、伏せ札は本人の投影だけに出る
{
  const saved = structuredClone({ state, secrets });
  const lastBattle = structuredClone(state.lastBattle);
  send(1, [2, 9, 4]);
  assert.deepEqual(state.committedReady, [false, true]);
  assert.deepEqual(state.lastBattle, lastBattle);
  assert.deepEqual(state.revealed, [[], []]);
  assert.deepEqual(project(0), state);
  assert.deepEqual(project(-1), state);
  assert.ok(!JSON.stringify(project(0)).includes("[2,9,4]"));
  const reloaded = JSON.parse(JSON.stringify({ state, secrets }));
  const mine = projectGameStateForSeat("three-fields", reloaded.state, reloaded.secrets, 1) as ThreeFieldsOnlineState;
  assert.deepEqual(mine, { ...state, myPending: [2, 9, 4] });
  assert.deepEqual(mine.lastBattle, lastBattle);
  ({ state, secrets } = saved);
}
playBattle(strong, spread); // ピンク 21・18・6、ブルー 9・12・24
assert.equal(state.results[1]?.winner, 0);
assert.equal(state.lastBattle?.battle, 1);
playBattle(spread, strong);
assert.equal(state.phase, "game-over");
assert.equal(state.results.length, 3);
assert.equal(state.results[2]?.winner, 1);
assert.equal(matchWinner(state.results), null);
// 1勝1敗1分けで引き分け。最終戦の札は盤に残る
assert.equal(state.battle, 2);
assert.deepEqual(state.revealed[0], spread);
assert.ok("error" in apply(0, place([1, 2, 3])));
assert.deepEqual(JSON.parse(JSON.stringify(projectGameStateForSeat("three-fields", state, null, 0))), state);

// 3戦の勝ち数で決着
({ state, secrets } = initialThreeFieldsOnline());
for (let i = 0; i < 3; i++) playBattle(strong, spread);
assert.equal(state.phase, "game-over");
assert.deepEqual(state.results.map((r) => r.winner), [0, 0, 0]);
assert.equal(matchWinner(state.results), 0);

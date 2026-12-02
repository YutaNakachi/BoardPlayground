import assert from "node:assert/strict";
import { parseMoveRequest } from "./move-request";
import { applyJiraiGlicoOnlineMove, initialJiraiSecrets, type JiraiGlicoOnlineState } from "./move-adapters/jirai-glico";
import { createInitialState, type MovePayload } from "./moves";
import { projectGameStateForSeat } from "./project-state";
import { acceptSimultaneousMoveVersion } from "./secret-move";
import { resolveMaxPlayers } from "./player-count";
import { canWatchGame } from "./room-invite";

let state = createInitialState("jirai-glico") as JiraiGlicoOnlineState;
let secrets = initialJiraiSecrets();
function move(seat: number, payload: MovePayload) {
  const parsed = parseMoveRequest({ move: payload, expectedVersion: 0 });
  assert.ok(parsed);
  const next = applyJiraiGlicoOnlineMove(state, secrets, seat, parsed.move);
  if ("error" in next) throw new Error(next.error);
  ({ state, secrets } = next);
}
const project = (seat: number) => projectGameStateForSeat("jirai-glico", state, secrets, seat);
const mines = (steps: number[]): MovePayload => ({ type: "jirai-mines", steps });
const rock: MovePayload = { type: "jirai-hand", hand: "rock" };
const scissors: MovePayload = { type: "jirai-hand", hand: "scissors" };

assert.equal(state.phase, "placement");
assert.equal(canWatchGame("jirai-glico"), false);
assert.equal(resolveMaxPlayers("jirai-glico", {}), 2);
for (const invalid of [mines([1, 1, 2]), mines([0, 2, 3]), mines([1, 2, 46]), mines([1, 2, 3.5]), mines([1, 2]), rock]) {
  assert.ok("error" in applyJiraiGlicoOnlineMove(state, secrets, 0, invalid));
}
assert.ok("error" in applyJiraiGlicoOnlineMove(state, secrets, 2, mines([1, 2, 3])));
move(1, mines([3, 41, 43]));
assert.deepEqual(state.committedReady, [false, true]);
assert.deepEqual(project(0), { ...state, myMines: [] });
assert.deepEqual(project(1), { ...state, myMines: [3, 41, 43] });
assert.deepEqual(project(-1), state);
assert.ok("error" in applyJiraiGlicoOnlineMove(state, secrets, 1, mines([1, 2, 3])));
move(0, mines([1, 2, 44]));
assert.equal(state.phase, "playing");
assert.deepEqual(project(0), { ...state, myMines: [1, 2, 44] });
assert.deepEqual(project(1), { ...state, myMines: [3, 41, 43] });
assert.deepEqual(project(-1), state);
assert.ok("error" in applyJiraiGlicoOnlineMove(state, secrets, 0, mines([1, 2, 3])));
move(0, rock);
assert.deepEqual(state.committedReady, [true, false]);
assert.equal((state as JiraiGlicoOnlineState).lastEvent, null);
assert.ok(!JSON.stringify(project(1)).includes("rock"));
assert.ok(!JSON.stringify(project(-1)).includes("rock"));
assert.ok(!JSON.stringify(state).includes("rock"));
assert.ok("error" in applyJiraiGlicoOnlineMove(state, secrets, 0, scissors));
assert.ok(acceptSimultaneousMoveVersion(3, 4, state.committedReady, 1));
assert.ok(!acceptSimultaneousMoveVersion(3, 4, state.committedReady, 0));
assert.ok(!acceptSimultaneousMoveVersion(2, 4, state.committedReady, 1));
move(1, scissors);
assert.ok(!acceptSimultaneousMoveVersion(4, 5, state.committedReady, 1));
assert.deepEqual(state.lastEvent?.hands, ["rock", "scissors"]);
assert.deepEqual(state.revealed, [{ owner: 1, step: 3, disabled: true }]);
assert.deepEqual(state.positions, [0, 0]);
assert.deepEqual(project(0), { ...state, myMines: [1, 2, 44] });
assert.deepEqual(project(-1), state);

for (let i = 0; i < 16; i++) {
  move(1, scissors);
  move(0, rock);
}
assert.equal(state.phase, "game-over");
assert.deepEqual(state.result, { winner: 0, reason: "goal" });
assert.ok("error" in applyJiraiGlicoOnlineMove(state, secrets, 0, rock));

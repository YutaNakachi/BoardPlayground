import assert from "node:assert/strict";
import { mergeGameOptions } from "./game-options";
import { resizePatch, roomSizeChoices, seatsFit } from "./room-resize";

assert.deepEqual(roomSizeChoices("nebula-link", {}), [2, 3, 4]);
assert.deepEqual(roomSizeChoices("ludo", {}), [2, 3, 4]);
assert.deepEqual(roomSizeChoices("number-read", { finalOnly: false }), [2, 3, 4, 5]);
assert.deepEqual(roomSizeChoices("number-read", { finalOnly: true }), []);
assert.deepEqual(roomSizeChoices("limited-element", {}), []);
assert.equal(seatsFit([{ seatIndex: 0 }, { seatIndex: 2 }], 2), false);
assert.equal(seatsFit([{ seatIndex: 0 }, { seatIndex: 2 }], 3), true);
const options = { playerCount: 4, firstPlayer: 2 };
assert.deepEqual(mergeGameOptions("ludo", options, resizePatch(options, 3)), { playerCount: 3, firstPlayer: 2 });
assert.deepEqual(mergeGameOptions("nebula-link", options, resizePatch(options, 2)), { playerCount: 2 });

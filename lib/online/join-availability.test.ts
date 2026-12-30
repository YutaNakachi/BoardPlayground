import assert from "node:assert/strict";
import { newSeat } from "./join-availability";
import { canWatchGame } from "./room-invite";
import { shouldResumeFromRoomUrl } from "./rejoin-room";

assert.deepEqual(newSeat("waiting", [0, 2], 3), { reason: null, seat: 1 });
assert.equal(newSeat("waiting", [0, 1], 2).reason, "full");
assert.equal(newSeat("playing", [0, 1], 2).reason, "playing");
assert.equal(newSeat("playing", [0], 3).reason, "playing");
assert.equal(newSeat("finished", [0, 1, 2], 3).reason, "finished");
assert.equal(canWatchGame("nebula-link"), true);
assert.equal(canWatchGame("king-and-spy"), false);
const idle = { roomCode: "ABC234", phase: "idle", hasRoom: false, displayName: null };
assert.equal(shouldResumeFromRoomUrl(idle), false);
assert.equal(shouldResumeFromRoomUrl({ ...idle, hasToken: true }), true);
assert.equal(shouldResumeFromRoomUrl({ ...idle, hasToken: true, hasRoom: true }), false);

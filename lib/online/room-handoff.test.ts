import assert from "node:assert/strict";
import { clearPendingJoin, prepareRoomHandoff, takeRoomHandoff } from "./join-room-pending";

const seat = {
  roomId: "room", code: "ABC234", playerId: "player", seatIndex: 1, resumed: false,
  gameSlug: "nebula-link", playerToken: "temporary", players: [], status: "waiting", hostSeat: 0,
};
prepareRoomHandoff(seat);
assert.equal(takeRoomHandoff("DEF234", seat.gameSlug), undefined);
assert.equal(takeRoomHandoff(seat.code, "ludo"), undefined);
assert.equal(takeRoomHandoff(seat.code, seat.gameSlug), seat);
assert.equal(takeRoomHandoff(seat.code, seat.gameSlug), undefined);
prepareRoomHandoff(seat);
clearPendingJoin();
assert.equal(takeRoomHandoff(seat.code, seat.gameSlug), undefined);

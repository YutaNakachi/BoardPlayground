import assert from "node:assert/strict";
import { isRoundId, rematchReadiness } from "./rematch-ready";
import { getOnlineResultReplayProps } from "./result-replay";
import type { RoomInfo } from "./types";

const roundId = "5b8d7c5f-0a7b-40d5-90a0-9ecf78fe86bb";
const room: RoomInfo = {
  id: "room",
  code: "ABC123",
  gameSlug: "ludo",
  status: "finished",
  maxPlayers: 3,
  players: [0, 1, 2].map((seatIndex) => ({ seatIndex, displayName: `Seat ${seatIndex}` })),
  hostSeat: 1,
  mySeat: 0,
  gameOptions: {},
  roundId,
  rematchReadySeats: [0],
};

assert.equal(isRoundId(roundId), true);
assert.equal(isRoundId("not-an-id"), false);
assert.deepEqual(rematchReadiness(room), { readyCount: 1, guestCount: 2, allReady: false });
assert.equal(rematchReadiness({ ...room, rematchReadySeats: [0, 2] }).allReady, true);
assert.equal(rematchReadiness({ ...room, players: room.players.slice(0, 2) }).allReady, false);
assert.equal(rematchReadiness({ ...room, hostSeat: null }).allReady, false);

let submitted: boolean | undefined;
const online = {
  room,
  mySeat: 0,
  isHost: false,
  rematchLoading: false,
  readyUpdating: false,
  leaving: false,
  error: null,
  handleLeave: () => {},
  handleRematchReady: (ready: boolean) => { submitted = ready; },
};
const start = () => {};
const reset = () => {};
const guest = getOnlineResultReplayProps(true, online, start, reset);
assert.equal(guest.replayLabel, "準備を取り消す");
guest.onReplay?.();
assert.equal(submitted, false);
const host = { ...online, isHost: true, mySeat: 1 };
assert.equal(getOnlineResultReplayProps(true, host, start, reset).onReplay, undefined);
const allReady = { ...host, room: { ...room, rematchReadySeats: [0, 2] } };
assert.equal(getOnlineResultReplayProps(true, allReady, start, reset).onReplay, start);
assert.equal(getOnlineResultReplayProps(false, host, start, reset).onReplay, reset);

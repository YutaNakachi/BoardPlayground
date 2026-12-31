import assert from "node:assert/strict";
import { fetchRoom, forfeitRoomMatch, RoomReadError, sendRoomMove } from "./room-client";

async function run() {
  const board = { state: { phase: "playing" }, version: 1, currentPlayer: 0 };
  const mixed = { room: { status: "waiting", roundId: "old" }, gameState: board };
  const next = { room: { status: "playing", roundId: "next" }, gameState: board };
  let reads = 0;
  globalThis.fetch = async () => Response.json(++reads === 1 ? mixed : next);
  assert.deepEqual(await fetchRoom("r"), next);
  assert.equal(reads, 2);

  globalThis.fetch = async () => Response.json({ ...mixed, room: { status: "finished" } });
  await assert.rejects(fetchRoom("r"), (e: unknown) => e instanceof RoomReadError && e.status === 503);
  globalThis.fetch = async () => Response.json({ error: "expired" }, { status: 410 });
  await assert.rejects(fetchRoom("r"), (e: unknown) => e instanceof RoomReadError && e.status === 410);

  const sent: unknown[] = [];
  globalThis.fetch = async (_, init) => {
    assert.equal(init?.method, "POST");
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ gameState: board });
  };
  await forfeitRoomMatch("r", "token", "old", "abandoned");
  await sendRoomMove("r", "token", { type: "ludo-roll" }, 1, "old");
  assert.deepEqual(sent, [
    { roundId: "old", kind: "abandoned" },
    { roundId: "old", move: { type: "ludo-roll" }, expectedVersion: 1 },
  ]);
}

void run();

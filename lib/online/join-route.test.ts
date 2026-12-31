import assert from "node:assert/strict";
import { POST } from "../../app/api/rooms/join/route";
import { getCachedBackendHealth } from "../api/require-online";
import { generatePlayerToken, hashPlayerToken, PLAYER_TOKEN_HEADER } from "./player-token";

// run-tests はファイルごとに別プロセス。DB 通信をすべて差し替える。
async function run() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://rooms.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
  await getCachedBackendHealth(Date.now(), async () => ({ configured: true, online: true, stats: true }));
  const playerId = crypto.randomUUID();
  const token = generatePlayerToken();
  const room = {
    id: crypto.randomUUID(), code: "ABC234", game_slug: "nebula-link",
    status: "waiting", max_players: 2, expires_at: new Date(Date.now() + 60000).toISOString(),
  };
  const players = [0, 1].map(seat_index => ({
    seat_index, player_id: crypto.randomUUID(), display_name: "Player " + seat_index,
    token_hash: hashPlayerToken(seat_index === 0 ? token : generatePlayerToken()),
  }));
  const writes: string[] = [];
  globalThis.fetch = async (input, init) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    if (path.endsWith("/rpc/api_rate_limit_hit")) return Response.json(true);
    if (init?.method !== "GET") writes.push(path);
    if (path.endsWith("/rooms")) return Response.json([room]);
    if (path.endsWith("/room_players")) return Response.json(players);
    throw new Error(path);
  };
  const post = (fields: object, saved = "") => POST(new Request("https://rooms.invalid/api/rooms/join", {
    method: "POST", headers: { [PLAYER_TOKEN_HEADER]: saved },
    body: JSON.stringify({ code: room.code, playerId, ...fields }),
  }));
  const preview = async (saved = "") => (await post({ preview: true }, saved)).json();
  assert.deepEqual(await preview(), { gameSlug: room.game_slug, reason: "full" });
  assert.deepEqual(await preview(token), { gameSlug: room.game_slug, reason: null });
  const full = await post({ displayName: "Late" });
  assert.equal(full.status, 409);
  assert.equal((await full.json()).reason, "full");
  players.pop();
  assert.equal((await preview()).reason, null);
  assert.equal((await post({ displayName: "Old", resumeOnly: true })).status, 403);
  room.status = "playing";
  const rejected = await post({ displayName: "Late" });
  assert.equal(rejected.status, 409);
  assert.equal((await rejected.json()).reason, "playing");
  assert.equal((await preview()).reason, "playing");
  assert.deepEqual(writes, []);
  const resumed = await post({ resumeOnly: true }, token);
  assert.equal(resumed.status, 200);
  assert.equal((await resumed.json()).seatIndex, 0);
  assert.deepEqual(writes, ["/rest/v1/rooms"]);
  room.expires_at = new Date(0).toISOString();
  assert.equal((await post({ preview: true }, token)).status, 410);
}

void run();

import {
  clientIpFromRequest,
  enforceRoomRateLimit,
  roomRateLimitBucket,
  ROOM_RATE_LIMITS,
} from "./api-rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

function req(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/rooms/create", { headers });
}

assert(
  clientIpFromRequest(req({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" })) === "203.0.113.5",
  "x-forwarded-for の先頭"
);
assert(clientIpFromRequest(req({ "x-real-ip": "198.51.100.2" })) === "198.51.100.2", "x-real-ip");
assert(
  clientIpFromRequest(req({ "x-real-ip": "198.51.100.2", "x-forwarded-for": "203.0.113.5" })) === "198.51.100.2",
  "x-real-ip を x-forwarded-for より優先"
);
assert(clientIpFromRequest(req()) === "unknown", "ヘッダーなし");

assert(roomRateLimitBucket("move", "abc") === "rooms:move:abc", "バケット名");
assert(
  ROOM_RATE_LIMITS.move.max >= 120,
  "着手は同じ回線の 2 人対戦でも引っかからない程度に緩い"
);

function fakeDb(result: { data: unknown; error: { message: string } | null }) {
  return {
    rpc: async () => result,
  } as unknown as SupabaseClient;
}

async function main() {
  const blocked = await enforceRoomRateLimit(fakeDb({ data: false, error: null }), req(), "create");
  assert(blocked?.status === 429, "上限超過は 429");
  const allowed = await enforceRoomRateLimit(fakeDb({ data: true, error: null }), req(), "create");
  assert(allowed === null, "上限内は通す");
  const failOpen = await enforceRoomRateLimit(
    fakeDb({ data: null, error: { message: "function does not exist" } }),
    req(),
    "join"
  );
  assert(failOpen === null, "関数が無いときは通す（フェイルオープン）");
  console.log("api-rate-limit.test.ts: ok");
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});

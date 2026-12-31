import assert from "node:assert/strict";
import { attemptPlayerToken, isWellFormedPlayerToken } from "./player-token";
import { hasPendingJoinAttempt, joinAttemptKey, postSeat } from "./room-attempt";

async function check() {
  const original = global.fetch;
  const keys: string[] = [];
  const send = () => postSeat(joinAttemptKey("ABC234"), "/join", { method: "POST" },
    () => {}, async () => new Error("refused"));
  try {
    global.fetch = async (_, init) => {
      const headers = new Headers(init?.headers);
      const req = new Request("https://example.com", { headers });
      const proof = attemptPlayerToken(req, "join:1");
      assert.ok(isWellFormedPlayerToken(proof));
      assert.notEqual(proof, attemptPlayerToken(req, "join:2"));
      keys.push(proof);
      if (keys.length === 1) throw new Error("network");
      if (keys.length === 2) return new Response("{");
      if (keys.length === 3) return Response.json({}, {status: 503});
      if (keys.length === 4) return Response.json({ ok: true });
      return Response.json({}, { status: 409 });
    };
    await assert.rejects(send());
    assert.ok(hasPendingJoinAttempt("abc234"));
    assert.deepEqual(await send(), {ok: true});
    assert.equal(new Set(keys).size, 1);
    assert.equal(hasPendingJoinAttempt("ABC234"), false);
    await assert.rejects(send(), /refused/);
    assert.equal(keys.length, 5);
    assert.notEqual(keys[0], keys[4]);
    assert.equal(hasPendingJoinAttempt("ABC234"), false);
  } finally {
    global.fetch = original;
  }
}
void check();

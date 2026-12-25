import assert from "node:assert/strict";
import { POLL_IDLE_AFTER_MS, REALTIME_SETTLE_MS, pollIntervalMs, refreshUntilVersion } from "./poll-interval";

const base = { phase: "playing", realtimeReady: true, hidden: false, idleMs: REALTIME_SETTLE_MS } as const;
assert.equal(pollIntervalMs(base), 5_000);
assert.equal(pollIntervalMs({ ...base, hidden: true }), 30_000);
assert.equal(pollIntervalMs({ ...base, realtimeReady: false }), 1_500);
assert.equal(pollIntervalMs({ ...base, phase: "waiting", realtimeReady: false }), 1_000);
assert.equal(pollIntervalMs({ ...base, phase: "finished", idleMs: POLL_IDLE_AFTER_MS }), 30_000);
assert.equal(pollIntervalMs({ ...base, idleMs: 0 }), 1_500);
assert.equal(pollIntervalMs({ ...base, idleMs: 0, hidden: true }), 30_000);
// 長考では遅くしない
assert.equal(pollIntervalMs({ ...base, idleMs: POLL_IDLE_AFTER_MS }), 5_000);

async function run(versions: number[], wanted: number) {
  let calls = 0;
  let current = 0;
  await refreshUntilVersion({
    refresh: async () => {
      current = versions[Math.min(calls++, versions.length - 1)];
    },
    reached: () => current >= wanted,
    wait: async () => undefined,
  });
  return calls;
}

void (async () => {
  assert.equal(await run([3], 3), 1);
  assert.equal(await run([2, 2, 3], 3), 3);
  // 届かなくても打ち切る（以後は定期確認に任せる）
  assert.equal(await run([2], 3), 4);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

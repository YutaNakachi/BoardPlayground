import {
  getCachedBackendHealth,
  healthCacheTtlMs,
  HEALTH_FAIL_TTL_MS,
  HEALTH_OK_TTL_MS,
  resetBackendHealthCache,
} from "./require-online";
import type { BackendHealth } from "@/lib/supabase/health";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const ok: BackendHealth = { configured: true, stats: true, online: true };
const down: BackendHealth = {
  configured: true,
  stats: false,
  online: false,
  reason: "db_error",
};

assert(healthCacheTtlMs(ok) === HEALTH_OK_TTL_MS, "正常は長め");
assert(healthCacheTtlMs(down) === HEALTH_FAIL_TTL_MS, "失敗は短め");
assert(HEALTH_FAIL_TTL_MS < HEALTH_OK_TTL_MS, "失敗の方が早く再確認");

async function main() {
  resetBackendHealthCache();
  let calls = 0;
  const check = async () => {
    calls++;
    return ok;
  };
  const t0 = Date.now();
  await Promise.all([
    getCachedBackendHealth(t0, check),
    getCachedBackendHealth(t0, check),
    getCachedBackendHealth(t0, check),
  ]);
  assert(calls === 1, "同時リクエストは 1 回の確認を共有");
  await getCachedBackendHealth(t0 + 1000, check);
  assert(calls === 1, "TTL 内はキャッシュ");
  await getCachedBackendHealth(t0 + HEALTH_OK_TTL_MS + 5000, check);
  assert(calls === 2, "TTL 切れで再確認");

  resetBackendHealthCache();
  let failCalls = 0;
  const failing = async () => {
    failCalls++;
    return down;
  };
  const t1 = Date.now();
  const first = await getCachedBackendHealth(t1, failing);
  assert(!first.online, "失敗を返す");
  await getCachedBackendHealth(t1 + HEALTH_FAIL_TTL_MS + 1000, failing);
  assert(failCalls === 2, "失敗は短い TTL で再確認");

  resetBackendHealthCache();
  console.log("require-online.test.ts: ok");
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});

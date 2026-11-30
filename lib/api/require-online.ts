import { API_ERROR, apiError } from "@/lib/api/errors";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { checkBackendHealth, type BackendHealth } from "@/lib/supabase/health";
import type { SupabaseClient } from "@supabase/supabase-js";

/** 正常時は 60 秒、失敗時は 5 秒だけ結果を使い回す（毎リクエストのヘルスチェック SELECT を避ける） */
export const HEALTH_OK_TTL_MS = 60_000;
export const HEALTH_FAIL_TTL_MS = 5_000;

export function healthCacheTtlMs(health: Pick<BackendHealth, "online">): number {
  return health.online ? HEALTH_OK_TTL_MS : HEALTH_FAIL_TTL_MS;
}

let cached: { health: BackendHealth; expiresAt: number } | null = null;
let inflight: Promise<BackendHealth> | null = null;

/** ヘルスチェックを TTL 付きでキャッシュする。同時リクエストは 1 回の確認を共有する。 */
export async function getCachedBackendHealth(
  now = Date.now(),
  check: () => Promise<BackendHealth> = checkBackendHealth
): Promise<BackendHealth> {
  if (cached && cached.expiresAt > now) return cached.health;
  if (!inflight) {
    inflight = check()
      .then((health) => {
        cached = { health, expiresAt: Date.now() + healthCacheTtlMs(health) };
        return health;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function resetBackendHealthCache(): void {
  cached = null;
  inflight = null;
}

export async function requireOnlineBackend(): Promise<
  { db: SupabaseClient } | Response
> {
  const health = await getCachedBackendHealth();
  if (!health.online) {
    return apiError(
      health.reason === "db_error" ? API_ERROR.DB_UNAVAILABLE : API_ERROR.ONLINE_NOT_CONFIGURED,
      503
    );
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return apiError(API_ERROR.ONLINE_NOT_CONFIGURED, 503);
  }

  return { db };
}

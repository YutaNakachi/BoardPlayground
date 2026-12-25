import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashIp } from "@/lib/stats/rate-limit";

/**
 * /api/rooms/* の IP 単位レート制限（固定ウィンドウ、DB の api_rate_limit_hit で原子的に数える）。
 * 学校など、同じ Wi-Fi の 1 クラスが一斉に遊んでも引っかからない程度に緩めにしている。
 * DB 側の関数が無い・失敗したときは制限せずに通す（オンライン対戦自体を止めない）。
 */

export type RoomRateLimitAction = "create" | "join" | "move" | "start" | "options" | "ready" | "leave" | "forfeit" | "watch";

export const ROOM_RATE_LIMITS: Record<
  RoomRateLimitAction,
  { windowSeconds: number; max: number }
> = {
  create: { windowSeconds: 600, max: 60 },
  join: { windowSeconds: 600, max: 180 },
  move: { windowSeconds: 60, max: 300 },
  start: { windowSeconds: 60, max: 30 },
  options: { windowSeconds: 60, max: 120 },
  ready: { windowSeconds: 60, max: 60 },
  leave: { windowSeconds: 60, max: 30 },
  forfeit: { windowSeconds: 60, max: 30 },
  watch: { windowSeconds: 60, max: 30 },
};

/**
 * 接続元の IP。Vercel と Cloudflare の両方が付ける x-real-ip を優先する。
 * Cloudflare Workers には x-forwarded-for が届かず、届いても利用者が書いた値のことがある。
 */
export function clientIpFromRequest(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}

export function roomRateLimitBucket(
  action: RoomRateLimitAction,
  ipHash: string
): string {
  return `rooms:${action}:${ipHash}`;
}

let warnedUnavailable = false;

/** 上限超過なら 429 の Response、通してよければ null */
export async function enforceRoomRateLimit(
  db: SupabaseClient,
  request: Request,
  action: RoomRateLimitAction
): Promise<Response | null> {
  const limit = ROOM_RATE_LIMITS[action];
  const bucket = roomRateLimitBucket(action, hashIp(clientIpFromRequest(request)));
  try {
    const { data, error } = await db.rpc("api_rate_limit_hit", {
      p_bucket: bucket,
      p_window_seconds: limit.windowSeconds,
      p_max: limit.max,
    });
    if (error) {
      if (!warnedUnavailable) {
        warnedUnavailable = true;
        console.warn("[rooms/rate-limit] unavailable:", error.message);
      }
      return null;
    }
    if (data === false) {
      return NextResponse.json(
        { error: "操作が多すぎます。少し待ってからもう一度お試しください" },
        {
          status: 429,
          headers: { "Retry-After": String(Math.min(limit.windowSeconds, 60)) },
        }
      );
    }
    return null;
  } catch (e) {
    console.warn("[rooms/rate-limit]", e instanceof Error ? e.message : e);
    return null;
  }
}

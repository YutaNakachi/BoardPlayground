import { API_ERROR, apiError } from "@/lib/api/errors";
import { getGameBySlug } from "@/lib/games";
import { isAutomatedBrowser } from "@/lib/stats/automated";
import { jstToday } from "@/lib/stats/jst-date";
import { isProductionSite } from "@/lib/site-env";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  if (!isProductionSite()) {
    return new Response(null, { status: 204 });
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") {
    return apiError(API_ERROR.INVALID_JSON, 403);
  }
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return apiError(API_ERROR.INVALID_JSON, 415);
  }

  let body: { slug?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return apiError(API_ERROR.INVALID_JSON, 400);
  }

  if (typeof body?.slug !== "string" || !body.slug) {
    return apiError(API_ERROR.MISSING_FIELDS, 400);
  }
  const game = getGameBySlug(body.slug);
  if (!game || game.status !== "playable") {
    return apiError(API_ERROR.UNKNOWN_GAME, 404);
  }

  if (isAutomatedBrowser(request)) return new Response(null, { status: 204 });

  const db = getSupabaseAdmin();
  if (!db) return apiError(API_ERROR.DB_UNAVAILABLE, 503);

  const { error } = await db.rpc("increment_game_rule_play_click", {
    p_game_slug: game.slug,
    p_click_date: jstToday(),
  });
  if (error) {
    console.error("[stats/rule-play-click]", error.message);
    return apiError(API_ERROR.DB_UNAVAILABLE, 503);
  }

  return new Response(null, { status: 204 });
}

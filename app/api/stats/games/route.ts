import { NextResponse } from "next/server";
import { fetchGameCounts } from "@/lib/stats/game-counts";

export const dynamic = "force-dynamic";

export async function GET() {
  const { counts, enabled } = await fetchGameCounts();
  return NextResponse.json(
    { counts, enabled },
    // 取れたときだけ1分使い回す（Cloudflare では cloudflare/worker.mjs が保存する）
    { headers: { "Cache-Control": enabled ? "public, s-maxage=60" : "no-store" } }
  );
}

import { NextResponse } from "next/server";
import { checkBackendHealth } from "@/lib/supabase/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await checkBackendHealth();
  return NextResponse.json(health, {
    // 正常なときだけ1分使い回す。失敗は残さず、復旧後すぐ戻るようにする
    headers: { "Cache-Control": health.online ? "public, s-maxage=60" : "no-store" },
  });
}

import { NextResponse } from "next/server";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { isRoomExpired, roomExpiredResponse } from "@/lib/online/room-member";
import { canWatchGame } from "@/lib/online/room-invite";

export async function GET(request: Request) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;
  const limited = await enforceRoomRateLimit(db, request, "watch");
  if (limited) return limited;
  const code = new URL(request.url).searchParams.get("code");
  if (!code || !/^[A-Z0-9]{6}$/.test(code)) {
    return NextResponse.json({ error: "観戦リンクが正しくありません" }, { status: 400 });
  }
  const { data: room, error } = await db
    .from("rooms")
    .select("id, game_slug, expires_at")
    .eq("code", code)
    .maybeSingle();
  if (error) {
    console.error("[rooms/watch]", error.message);
    return NextResponse.json({ error: "部屋情報を取得できませんでした" }, { status: 503 });
  }
  if (!room || !canWatchGame(room.game_slug)) {
    return NextResponse.json({ error: "観戦できる部屋が見つかりません" }, { status: 404 });
  }
  if (isRoomExpired(room.expires_at)) return roomExpiredResponse();
  return NextResponse.json(
    { roomId: room.id, gameSlug: room.game_slug },
    { headers: { "Cache-Control": "no-store" } }
  );
}

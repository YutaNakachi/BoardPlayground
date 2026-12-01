import { NextResponse } from "next/server";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { hashPlayerToken, readPlayerTokenHeader } from "@/lib/online/player-token";
import { isRoundId } from "@/lib/online/rematch-ready";
import { isMissingHardeningMigration } from "@/lib/online/room-schema";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;
  const limited = await enforceRoomRateLimit(db, request, "leave");
  if (limited) return limited;
  const token = readPlayerTokenHeader(request);
  if (!token) {
    return NextResponse.json({ error: "部屋の参加情報がありません" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  if (!isRoundId(body?.roundId)) {
    return NextResponse.json({ error: "対局の識別子が正しくありません" }, { status: 400 });
  }

  const { id } = await params;
  const { data, error } = await db.rpc("room_leave", {
    p_room_id: id,
    p_token_hash: hashPlayerToken(token),
    p_round_id: body.roundId,
  });
  if (error) {
    const missing = isMissingHardeningMigration(error);
    console.error("[rooms/leave]", error.message);
    return NextResponse.json(
      { error: missing ? "データベースのマイグレーション（012_online_room_leave.sql）が未適用です。" : "退出できませんでした" },
      { status: missing ? 503 : 500 }
    );
  }
  // 再送時にすでに席や部屋が消えていても、クライアントは退出済みとして終了できる。
  if (data === "left" || data === "gone" || data === "not-member") {
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json(
    { error: data === "playing" ? "対局中は退出できません" : "部屋の状況が変わりました。もう一度お試しください" },
    { status: 409 }
  );
}

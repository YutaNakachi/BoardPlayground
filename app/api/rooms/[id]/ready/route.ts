import { NextResponse } from "next/server";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { isRoundId } from "@/lib/online/rematch-ready";
import { authenticateRoomMember } from "@/lib/online/room-member";
import {
  isMissingHardeningMigration,
  REMATCH_READY_MIGRATION_HINT,
} from "@/lib/online/room-schema";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;
  const limited = await enforceRoomRateLimit(db, request, "ready");
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  if (!isRoundId(body?.roundId) || typeof body?.ready !== "boolean") {
    return NextResponse.json({ error: "準備の指定が正しくありません" }, { status: 400 });
  }

  const { id } = await params;
  const member = await authenticateRoomMember(db, id, request);
  if (member instanceof Response) return member;
  const { data, error } = await db.rpc("room_set_rematch_ready", {
    p_room_id: id,
    p_player_id: member.playerId,
    p_round_id: body.roundId,
    p_ready: body.ready,
  });
  if (error) {
    const missingMigration = isMissingHardeningMigration(error);
    console.error("[rooms/ready]", error.message);
    return NextResponse.json(
      { error: missingMigration ? REMATCH_READY_MIGRATION_HINT : "準備状態を保存できませんでした" },
      { status: missingMigration ? 503 : 500 }
    );
  }
  if (data !== true) {
    return NextResponse.json({ error: "準備状態を変更できません。部屋の状況を確認してください" }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { API_ERROR, apiError } from "@/lib/api/errors";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { mergeGameOptions } from "@/lib/online/game-options";
import { isMissingGameOptionsColumn } from "@/lib/online/room-schema";
import { isOnlineGame } from "@/lib/online/types";
import {
  authenticateRoomMember,
  isRoomExpired,
  roomExpiredResponse,
} from "@/lib/online/room-member";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;

  const limited = await enforceRoomRateLimit(db, request, "options");
  if (limited) return limited;

  const { id } = await params;

  let body: { gameOptions?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return apiError(API_ERROR.INVALID_JSON, 400);
  }

  const { gameOptions } = body;
  if (!gameOptions) {
    return apiError(API_ERROR.MISSING_FIELDS, 400);
  }

  const roomSelectWithOptions = await db
    .from("rooms")
    .select("id, game_slug, status, host_player_id, game_options, max_players, expires_at")
    .eq("id", id)
    .maybeSingle();

  let room = roomSelectWithOptions.data;
  if (roomSelectWithOptions.error && isMissingGameOptionsColumn(roomSelectWithOptions.error)) {
    return NextResponse.json(
      { error: "モード選択を保存できません。データベースのマイグレーションが未適用です。" },
      { status: 503 }
    );
  }
  if (roomSelectWithOptions.error) {
    console.error("[rooms/options]", roomSelectWithOptions.error.message);
    return NextResponse.json({ error: "部屋情報の取得に失敗しました" }, { status: 500 });
  }

  if (!room) {
    return NextResponse.json({ error: "部屋が見つかりません" }, { status: 404 });
  }

  if (isRoomExpired(room.expires_at)) {
    return roomExpiredResponse();
  }

  const member = await authenticateRoomMember(db, id, request);
  if (member instanceof Response) return member;

  if (room.host_player_id !== member.playerId) {
    return NextResponse.json({ error: "ホストのみ変更できます" }, { status: 403 });
  }

  if (room.status !== "waiting" && room.status !== "finished") {
    const { data: stateRow } = await db
      .from("room_state")
      .select("state")
      .eq("room_id", id)
      .maybeSingle();
    const phase =
      stateRow?.state &&
      typeof stateRow.state === "object" &&
      "phase" in stateRow.state
        ? (stateRow.state as { phase?: unknown }).phase
        : null;
    if (phase !== "game-over") {
      return NextResponse.json(
        { error: "待機中または終局後のみ変更できます" },
        { status: 409 }
      );
    }
  }

  if (!isOnlineGame(room.game_slug)) {
    return apiError(API_ERROR.ONLINE_GAME_UNSUPPORTED, 400);
  }

  const merged = mergeGameOptions(room.game_slug, room.game_options, gameOptions);
  if (merged === null || (room.game_slug === "number-read" && "playerCount" in merged && merged.playerCount !== room.max_players)) {
    return apiError("対戦設定が正しくありません", 400);
  }

  const { data: updated, error } = await db
    .from("rooms")
    .update({ game_options: merged })
    .eq("id", id)
    .eq("host_player_id", member.playerId)
    .eq("status", room.status)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[rooms/options]", error.message);
    return NextResponse.json({ error: "設定の保存に失敗しました" }, { status: 500 });
  }
  if (!updated) {
    return NextResponse.json({ error: "部屋の状況が変わりました" }, { status: 409 });
  }

  return NextResponse.json({ ok: true, gameOptions: merged });
}

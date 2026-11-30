import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashPlayerToken, readPlayerTokenHeader } from "./player-token";
import {
  isMissingHardeningMigration,
  ONLINE_HARDENING_MIGRATION_HINT,
} from "./room-schema";

export type RoomMember = {
  playerId: string;
  seatIndex: number;
  displayName: string;
};

/**
 * x-player-token ヘッダーから部屋の席を特定する（サーバー専用）。
 * 失敗時はそのまま返せる Response。
 */
export async function authenticateRoomMember(
  db: SupabaseClient,
  roomId: string,
  request: Request
): Promise<RoomMember | Response> {
  const token = readPlayerTokenHeader(request);
  if (!token) {
    return NextResponse.json(
      { error: "部屋の参加情報がありません。部屋に入り直してください。" },
      { status: 401 }
    );
  }

  const { data, error } = await db
    .from("room_players")
    .select("player_id, seat_index, display_name")
    .eq("room_id", roomId)
    .eq("token_hash", hashPlayerToken(token))
    .maybeSingle();

  if (error) {
    console.error("[rooms/auth]", error.message);
    if (isMissingHardeningMigration(error)) {
      return NextResponse.json({ error: ONLINE_HARDENING_MIGRATION_HINT }, { status: 503 });
    }
    return NextResponse.json({ error: "部屋情報の取得に失敗しました" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "この部屋の参加者ではありません" }, { status: 403 });
  }

  return {
    playerId: data.player_id,
    seatIndex: data.seat_index,
    displayName: data.display_name,
  };
}

/** 期限切れかどうか（expires_at が読めないときは期限切れ扱いにしない） */
export function isRoomExpired(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const t = new Date(expiresAt).getTime();
  return Number.isFinite(t) && t < now;
}

export function roomExpiredResponse() {
  return NextResponse.json({ error: "部屋の有効期限が切れています" }, { status: 410 });
}

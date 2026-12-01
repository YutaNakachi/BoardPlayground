import { NextResponse } from "next/server";
import { API_ERROR, apiError } from "@/lib/api/errors";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { isValidPlayerId } from "@/lib/online/player-id";
import {
  generatePlayerToken,
  hashPlayerToken,
  readPlayerTokenHeader,
} from "@/lib/online/player-token";
import {
  isMissingGameOptionsColumn,
  isMissingHardeningMigration,
  isUniqueViolation,
  ONLINE_HARDENING_MIGRATION_HINT,
} from "@/lib/online/room-schema";
import { nextFreeSeatIndex } from "@/lib/online/player-count";
import { isRoomExpired, roomExpiredResponse } from "@/lib/online/room-member";
import {
  buildRoomView,
  findRowByToken,
  rosterFromQuery,
  type RoomPlayerRow,
} from "@/lib/online/room-read";

/** 席の取り合い（一意制約違反）で再試行する回数 */
const SEAT_RETRY = 4;
const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

export async function POST(request: Request) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;

  const limited = await enforceRoomRateLimit(db, request, "join");
  if (limited) return limited;

  let body: {
    code?: string;
    displayName?: string;
    playerId?: string;
  };
  try {
    body = await request.json();
  } catch {
    return apiError(API_ERROR.INVALID_JSON, 400);
  }

  const { code, displayName, playerId } = body;
  if (!code || !displayName || !playerId) {
    return apiError(API_ERROR.MISSING_FIELDS, 400);
  }
  if (!isValidPlayerId(playerId)) {
    return NextResponse.json({ error: "プレイヤー ID が不正です。ページを再読み込みしてください。" }, { status: 400 });
  }

  const normalizedCode = code.trim().toUpperCase();

  const roomSelectWithOptions = await db
    .from("rooms")
    .select(
      "id, code, game_slug, status, host_player_id, expires_at, game_options, max_players"
    )
    .eq("code", normalizedCode)
    .maybeSingle();

  let room = roomSelectWithOptions.data;
  if (roomSelectWithOptions.error && isMissingGameOptionsColumn(roomSelectWithOptions.error)) {
    const roomSelectBase = await db
      .from("rooms")
      .select(
        "id, code, game_slug, status, host_player_id, expires_at, max_players"
      )
      .eq("code", normalizedCode)
      .maybeSingle();
    room = roomSelectBase.data
      ? {
          ...roomSelectBase.data,
          game_options: {},
          max_players: roomSelectBase.data.max_players ?? 2,
        }
      : null;
  } else if (roomSelectWithOptions.error) {
    console.error("[rooms/join]", roomSelectWithOptions.error.message);
    return NextResponse.json({ error: "部屋情報の取得に失敗しました" }, { status: 500 });
  }

  if (!room) {
    return NextResponse.json({ error: "部屋が見つかりません" }, { status: 404 });
  }

  if (isRoomExpired(room.expires_at)) {
    return roomExpiredResponse();
  }

  const loadPlayers = async () =>
    db
      .from("room_players")
      .select("player_id, seat_index, display_name, token_hash")
      .eq("room_id", room.id)
      .order("seat_index");

  const presentedToken = readPlayerTokenHeader(request);
  let seatIndex = -1;
  let playerToken: string | null = null;

  for (let attempt = 0; attempt < SEAT_RETRY && seatIndex < 0; attempt++) {
    const { data: existingPlayers, error: playersError } = await loadPlayers();
    if (playersError) {
      console.error("[rooms/join] players", playersError.message);
      if (isMissingHardeningMigration(playersError)) {
        return NextResponse.json({ error: ONLINE_HARDENING_MIGRATION_HINT }, { status: 503 });
      }
      return NextResponse.json({ error: "部屋情報の取得に失敗しました" }, { status: 500 });
    }
    const rows = (existingPlayers ?? []) as RoomPlayerRow[];

    // 1) 同じブラウザの再入室: トークンで席を特定する
    const byToken = findRowByToken(rows, presentedToken);
    if (byToken) {
      seatIndex = byToken.seat_index;
      playerToken = presentedToken;
      break;
    }

    // 2) playerId は一致するがトークンが無い・違う
    const byPlayerId = rows.find((p) => p.player_id === playerId);
    if (byPlayerId) {
      if (byPlayerId.token_hash) {
        return NextResponse.json(
          {
            error:
              "この部屋には別のタブやブラウザで参加済みです。参加したときの画面から続けてください。",
          },
          { status: 403 }
        );
      }
      // マイグレーション前に参加した席（token_hash なし）は、一度だけトークンを発行して引き継ぐ
      const fresh = generatePlayerToken();
      const { data: claimed, error: claimError } = await db
        .from("room_players")
        .update({ token_hash: hashPlayerToken(fresh) })
        .eq("room_id", room.id)
        .eq("player_id", playerId)
        .is("token_hash", null)
        .select("seat_index");
      if (claimError) {
        console.error("[rooms/join] claim", claimError.message);
        return NextResponse.json({ error: "参加に失敗しました" }, { status: 500 });
      }
      if (!claimed || claimed.length === 0) {
        continue;
      }
      seatIndex = byPlayerId.seat_index;
      playerToken = fresh;
      break;
    }

    // 3) 新規参加
    if (room.status !== "waiting") {
      return NextResponse.json({ error: "ゲームは既に開始されています" }, { status: 409 });
    }
    const maxPlayers = room.max_players ?? 2;
    const freeSeat = nextFreeSeatIndex(
      rows.map((p) => p.seat_index),
      maxPlayers
    );
    if (rows.length >= maxPlayers || freeSeat === null) {
      return NextResponse.json({ error: "部屋が満員です" }, { status: 409 });
    }
    const fresh = generatePlayerToken();
    const { error } = await db.from("room_players").insert({
      room_id: room.id,
      player_id: playerId,
      seat_index: freeSeat,
      display_name: displayName.slice(0, 20),
      token_hash: hashPlayerToken(fresh),
    });
    if (error) {
      // 同時参加で席が埋まった: 名簿を取り直して次の席を試す
      if (isUniqueViolation(error)) continue;
      console.error("[rooms/join] insert", error.message);
      if (isMissingHardeningMigration(error)) {
        return NextResponse.json({ error: ONLINE_HARDENING_MIGRATION_HINT }, { status: 503 });
      }
      return NextResponse.json({ error: "参加に失敗しました" }, { status: 500 });
    }
    seatIndex = freeSeat;
    playerToken = fresh;
  }

  if (seatIndex < 0 || !playerToken) {
    return NextResponse.json(
      { error: "参加が混み合っています。もう一度お試しください" },
      { status: 409 }
    );
  }

  // 参加・再入室も活動とみなし、期限を延ばす（短くはしない）
  const extendedExpiry = new Date(Date.now() + ROOM_TTL_MS).toISOString();
  await db
    .from("rooms")
    .update({ expires_at: extendedExpiry })
    .eq("id", room.id)
    .lt("expires_at", extendedExpiry);

  const { data: players } = await loadPlayers();
  const rows = (players ?? []) as RoomPlayerRow[];
  const roster = rosterFromQuery(rows, false, seatIndex) ?? [];
  const view = buildRoomView(room, roster, rows, seatIndex);

  return NextResponse.json(
    {
      roomId: room.id,
      code: room.code,
      playerId,
      playerToken,
      seatIndex,
      status: room.status,
      gameSlug: room.game_slug,
      hostSeat: view.hostSeat,
      maxPlayers: view.maxPlayers,
      gameOptions: view.gameOptions,
      players: roster,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

import { NextResponse } from "next/server";
import { API_ERROR, apiError } from "@/lib/api/errors";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { getRegisteredGameBySlug } from "@/lib/games";
import { isValidPlayerId } from "@/lib/online/player-id";
import { ROOM_PASSPHRASE_PLACEHOLDER } from "@/lib/online/room-auth";
import {
  hasNonDefaultGameOptions,
  resolveMaxPlayers,
  validateGameOptions,
} from "@/lib/online/game-options";
import { gameAllowsVariablePlayerCount } from "@/lib/online/player-count";
import { generatePlayerToken, hashPlayerToken } from "@/lib/online/player-token";
import {
  isMissingGameOptionsColumn,
  isMissingHardeningMigration,
  isUniqueViolation,
  ONLINE_HARDENING_MIGRATION_HINT,
} from "@/lib/online/room-schema";
import { generateRoomCode } from "@/lib/online/room-code";
import { isOnlineGame, type OnlineGameSlug } from "@/lib/online/types";

const ROOM_CODE_ATTEMPTS = 6;

export async function POST(request: Request) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;

  const limited = await enforceRoomRateLimit(db, request, "create");
  if (limited) return limited;

  let body: {
    gameSlug?: string;
    displayName?: string;
    playerId?: string;
    gameOptions?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return apiError(API_ERROR.INVALID_JSON, 400);
  }

  const { gameSlug, displayName, playerId, gameOptions } = body;
  if (!gameSlug || !displayName || !playerId) {
    return apiError(API_ERROR.MISSING_FIELDS, 400);
  }
  if (!isValidPlayerId(playerId)) {
    return NextResponse.json({ error: "プレイヤー ID が不正です。ページを再読み込みしてください。" }, { status: 400 });
  }

  if (!isOnlineGame(gameSlug)) {
    return NextResponse.json({ error: "Game does not support online play" }, { status: 400 });
  }

  const validatedOptions = validateGameOptions(gameSlug as OnlineGameSlug, gameOptions);
  if (validatedOptions === null) {
    return NextResponse.json({ error: "Invalid game options" }, { status: 400 });
  }

  // 非掲載でも登録済みなら部屋を作る。一覧用の getGameBySlug は listed だけを返す。
  const game = getRegisteredGameBySlug(gameSlug);
  if (!game || game.status !== "playable") {
    return NextResponse.json({ error: "Unknown game" }, { status: 404 });
  }

  const maxPlayers = resolveMaxPlayers(gameSlug, validatedOptions);
  if (maxPlayers === null) {
    const message = gameAllowsVariablePlayerCount(game)
      ? "人数（2〜4）を選んでください"
      : "Invalid game options";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const baseRoomInsert = {
    game_slug: gameSlug,
    passphrase_hash: ROOM_PASSPHRASE_PLACEHOLDER,
    status: "waiting",
    host_player_id: playerId,
    max_players: maxPlayers,
  };

  const insertRoom = async (code: string) => {
    const withOptions = await db
      .from("rooms")
      .insert({ ...baseRoomInsert, code, game_options: validatedOptions })
      .select("id, code")
      .single();
    if (!withOptions.error || !isMissingGameOptionsColumn(withOptions.error)) {
      return { result: withOptions, optionsUnsupported: false };
    }
    if (hasNonDefaultGameOptions(gameSlug as OnlineGameSlug, validatedOptions)) {
      return { result: withOptions, optionsUnsupported: true };
    }
    const base = await db
      .from("rooms")
      .insert({ ...baseRoomInsert, code })
      .select("id, code")
      .single();
    return { result: base, optionsUnsupported: false };
  };

  // 部屋コードは暗号学的乱数。一意制約に当たったら作り直す（事前 SELECT は競合に弱いので使わない）
  let roomInsert: Awaited<ReturnType<typeof insertRoom>>["result"] | null = null;
  for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt++) {
    const { result, optionsUnsupported } = await insertRoom(generateRoomCode());
    if (optionsUnsupported) {
      return NextResponse.json(
        {
          error:
            "モード選択を保存できません。データベースのマイグレーション（game_options）が未適用の可能性があります。",
        },
        { status: 503 }
      );
    }
    roomInsert = result;
    if (!isUniqueViolation(result.error)) break;
  }

  if (!roomInsert || isUniqueViolation(roomInsert.error)) {
    console.error("[rooms/create] room code collisions");
    return NextResponse.json(
      { error: "部屋コードを用意できませんでした。もう一度お試しください" },
      { status: 503 }
    );
  }

  const { data: room, error: roomError } = roomInsert;

  if (roomError || !room) {
    console.error("[rooms/create]", roomError?.message);
    if (isMissingGameOptionsColumn(roomError)) {
      return apiError(API_ERROR.DB_UNAVAILABLE, 503);
    }
    return apiError(API_ERROR.CREATE_ROOM_FAILED, 500);
  }

  // 操作の認証用トークン。平文はこの応答でだけ返し、DB にはハッシュを保存する。
  const playerToken = generatePlayerToken();
  const { error: playerError } = await db.from("room_players").insert({
    room_id: room.id,
    player_id: playerId,
    seat_index: 0,
    display_name: displayName.slice(0, 20),
    token_hash: hashPlayerToken(playerToken),
  });

  if (playerError) {
    console.error("[rooms/create] player", playerError.message);
    await db.from("rooms").delete().eq("id", room.id);
    if (isMissingHardeningMigration(playerError)) {
      return NextResponse.json({ error: ONLINE_HARDENING_MIGRATION_HINT }, { status: 503 });
    }
    return apiError(API_ERROR.JOIN_ROOM_FAILED, 500);
  }

  return NextResponse.json(
    {
      roomId: room.id,
      code: room.code,
      playerId,
      playerToken,
      seatIndex: 0,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

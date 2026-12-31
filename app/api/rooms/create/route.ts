import { NextResponse } from "next/server";
import { API_ERROR, apiError } from "@/lib/api/errors";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { getRegisteredGameBySlug } from "@/lib/games";
import { isValidPlayerId } from "@/lib/online/player-id";
import { ROOM_PASSPHRASE_PLACEHOLDER } from "@/lib/online/room-auth";
import {
  resolveMaxPlayers,
  validateGameOptions,
} from "@/lib/online/game-options";
import { gameAllowsVariablePlayerCount } from "@/lib/online/player-count";
import { attemptPlayerToken, generatePlayerToken, hashPlayerToken } from "@/lib/online/player-token";
import { isUniqueViolation } from "@/lib/online/room-schema";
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
  if (!gameSlug || typeof displayName !== "string" || !displayName.trim() || !playerId) {
    return apiError(API_ERROR.MISSING_FIELDS, 400);
  }
  if (!isValidPlayerId(playerId)) {
    return NextResponse.json({ error: "プレイヤー ID が不正です。ページを再読み込みしてください。" }, { status: 400 });
  }

  if (!isOnlineGame(gameSlug)) {
    return NextResponse.json({ error: "オンライン対戦に対応していないゲームです" }, { status: 400 });
  }

  const validatedOptions = validateGameOptions(gameSlug as OnlineGameSlug, gameOptions);
  if (validatedOptions === null) {
    return NextResponse.json({ error: "対戦設定が正しくありません" }, { status: 400 });
  }

  // 非掲載でも登録済みなら部屋を作る。一覧用の getGameBySlug は listed だけを返す。
  const game = getRegisteredGameBySlug(gameSlug);
  if (!game || game.status !== "playable") {
    return NextResponse.json({ error: "ゲームが見つかりません" }, { status: 404 });
  }

  const maxPlayers = resolveMaxPlayers(gameSlug, validatedOptions);
  if (maxPlayers === null) {
    const message = gameAllowsVariablePlayerCount(game)
      ? `人数（2〜${game.playersMax}）を選んでください`
      : "対戦設定が正しくありません";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const playerToken = attemptPlayerToken(request, "create:" + gameSlug) ?? generatePlayerToken();
  for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt++) {
    const { data, error } = await db.rpc("room_create_once", {
      p_code: generateRoomCode(),
      p_game_slug: gameSlug,
      p_options: validatedOptions,
      p_size: maxPlayers,
      p_host: playerId,
      p_name: displayName.slice(0, 20),
      p_token_hash: hashPlayerToken(playerToken),
      p_placeholder: ROOM_PASSPHRASE_PLACEHOLDER,
    });
    if (isUniqueViolation(error)) continue;
    if (error) {
      console.error("[rooms/create]", error.code);
      return apiError(API_ERROR.CREATE_ROOM_FAILED, 503);
    }
    if (!data) return apiError("前の部屋の席がなくなりました。もう一度作成してください", 409);
    return NextResponse.json(
      { ...data, playerToken, seatIndex: 0 },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  return apiError("部屋コードを用意できませんでした。もう一度お試しください", 503);
}

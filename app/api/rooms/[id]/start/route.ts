import { NextResponse } from "next/server";
import { API_ERROR, apiError } from "@/lib/api/errors";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import {
  initialCurrentPlayerSeat,
  mergeGameOptions,
} from "@/lib/online/game-options";
import { kingRoleSeatFromHost, parseHostStartsAsKing } from "@/lib/play/king-and-spy/game-options";
import {
  initialKingAndSpyPublicState,
  initialKingAndSpySecrets,
} from "@/lib/play/king-and-spy/state";
import { initialNumberReadOnline } from "@/lib/online/move-adapters/number-read";
import { initialMonkMemoryOnline } from "@/lib/online/move-adapters/monk-memory";
import { numberReadOptions } from "@/lib/online/player-count";
import { initialLimitedElementOnline } from "@/lib/online/move-adapters/limited-element";
import { initialJiraiSecrets } from "@/lib/online/move-adapters/jirai-glico";
import { initialThreeFieldsOnline } from "@/lib/online/move-adapters/three-fields";
import { initialDeclareRaceOnline } from "@/lib/online/move-adapters/declare-race";
import { createInitialState, turnSeatForState } from "@/lib/online/moves";
import type { GameState } from "@/lib/online/moves";
import { isRoundId } from "@/lib/online/rematch-ready";
import { startRoomGameAtomic } from "@/lib/online/room-commit";
import { probeRoomSecretsTable } from "@/lib/online/room-secrets";
import {
  isMissingGameOptionsColumn,
  REMATCH_READY_MIGRATION_HINT,
} from "@/lib/online/room-schema";
import { isOnlineSecretGame } from "@/lib/online/secret-games";
import { isOnlineGame } from "@/lib/online/types";
import { parseOpeningSeat } from "@/lib/online/player-count";
import { isAutomatedBrowser } from "@/lib/stats/automated";
import { incrementPlayCount } from "@/lib/stats/record-play";
import {
  authenticateRoomMember,
  isRoomExpired,
  roomExpiredResponse,
} from "@/lib/online/room-member";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;

  const limited = await enforceRoomRateLimit(db, request, "start");
  if (limited) return limited;

  const { id } = await params;

  let body: {
    firstPlayer?: number;
    gameOptions?: Record<string, unknown>;
    roundId?: string;
  };
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return apiError(API_ERROR.INVALID_JSON, 400);
    }
    body = parsed;
  } catch {
    return apiError(API_ERROR.INVALID_JSON, 400);
  }

  const { firstPlayer: requestedFirstPlayer, gameOptions: requestedOptions, roundId } =
    body;
  if (roundId !== undefined && !isRoundId(roundId)) {
    return NextResponse.json({ error: "対局の識別子が正しくありません" }, { status: 400 });
  }

  const roomSelectWithOptions = await db
    .from("rooms")
    .select("id, game_slug, status, host_player_id, game_options, max_players, expires_at")
    .eq("id", id)
    .maybeSingle();

  let room = roomSelectWithOptions.data;
  if (roomSelectWithOptions.error && isMissingGameOptionsColumn(roomSelectWithOptions.error)) {
    const roomSelectBase = await db
      .from("rooms")
      .select("id, game_slug, status, host_player_id, max_players, expires_at")
      .eq("id", id)
      .maybeSingle();
    room = roomSelectBase.data
      ? {
          ...roomSelectBase.data,
          game_options: {},
          max_players: roomSelectBase.data.max_players ?? 2,
        }
      : null;
  } else if (roomSelectWithOptions.error) {
    console.error("[rooms/start]", roomSelectWithOptions.error.message);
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
    return NextResponse.json({ error: "ホストのみ開始できます" }, { status: 403 });
  }

  if (room.status !== "waiting" && room.status !== "finished") {
    // 終局したのに status 更新だけ失敗した旧データは、終局状態なら再戦できる
    const { data: stateRow } = await db
      .from("room_state")
      .select("state")
      .eq("room_id", id)
      .maybeSingle();
    const phase = (stateRow?.state as { phase?: unknown } | null)?.phase;
    if (room.status !== "playing" || phase !== "game-over") {
      return NextResponse.json({ error: "既に開始されています" }, { status: 409 });
    }
  }

  const { count } = await db
    .from("room_players")
    .select("*", { count: "exact", head: true })
    .eq("room_id", id);

  const maxPlayers = room.max_players ?? 2;
  if ((count ?? 0) !== maxPlayers) {
    return NextResponse.json(
      { error: "目標人数が揃っていません" },
      { status: 409 }
    );
  }

  if (isOnlineSecretGame(room.game_slug)) {
    const secretsReady = await probeRoomSecretsTable(db);
    if (!secretsReady.ok) {
      return NextResponse.json(
        { error: secretsReady.message, code: secretsReady.code },
        { status: 503 }
      );
    }
  }

  if (!isOnlineGame(room.game_slug)) {
    return apiError(API_ERROR.ONLINE_GAME_UNSUPPORTED, 400);
  }

  const optionPatch: Record<string, unknown> = { ...(requestedOptions ?? {}) };
  if (requestedFirstPlayer !== undefined) {
    optionPatch.firstPlayer = requestedFirstPlayer;
  }
  const gameOptions = mergeGameOptions(room.game_slug, room.game_options, optionPatch);

  if (gameOptions === null || ("playerCount" in gameOptions && gameOptions.playerCount !== maxPlayers)) {
    return NextResponse.json({ error: "対戦設定が正しくありません" }, { status: 400 });
  }

  const { data: seatPlayers } = await db
    .from("room_players")
    .select("player_id, seat_index")
    .eq("room_id", id);

  let gameOptionsToStore = gameOptions;
  let secretsPayload: unknown | null = null;
  let initialState: ReturnType<typeof createInitialState>;

  if (room.game_slug === "king-and-spy") {
    const hostSeat =
      (seatPlayers ?? []).find((p) => p.player_id === room.host_player_id)
        ?.seat_index ?? 0;
    const kingRoleSeat = kingRoleSeatFromHost(
      hostSeat as 0 | 1,
      parseHostStartsAsKing(gameOptions)
    );
    gameOptionsToStore = { ...gameOptions, kingRoleSeat };
    initialState = initialKingAndSpyPublicState(kingRoleSeat);
    secretsPayload = initialKingAndSpySecrets(kingRoleSeat);
  } else if (room.game_slug === "number-read") {
    const options = numberReadOptions(gameOptions);
    if (!options || options.playerCount !== maxPlayers) return apiError("対戦人数が正しくありません", 400);
    const initial = initialNumberReadOnline(maxPlayers, options.finalOnly);
    initialState = initial.state;
    secretsPayload = initial.secrets;
  } else if (room.game_slug === "monk-memory") {
    const first = parseOpeningSeat(gameOptions, 2);
    if (first === null || maxPlayers !== 2) return apiError("対戦設定が正しくありません", 400);
    const initial = initialMonkMemoryOnline(first);
    initialState = initial.state;
    secretsPayload = initial.secrets;
  } else if (room.game_slug === "declare-race") {
    const first = parseOpeningSeat(gameOptions, 2);
    if ((first !== 0 && first !== 1) || maxPlayers !== 2) return apiError("対戦設定が正しくありません", 400);
    const initial = initialDeclareRaceOnline(first);
    initialState = initial.state;
    secretsPayload = initial.secrets;
  } else if (room.game_slug === "limited-element") {
    if (maxPlayers !== 2) return NextResponse.json({ error: "Invalid player count" }, { status: 400 });
    const initial = initialLimitedElementOnline();
    initialState = initial.state;
    secretsPayload = initial.secrets;
  } else if (room.game_slug === "three-fields") {
    if (maxPlayers !== 2) return NextResponse.json({ error: "Invalid player count" }, { status: 400 });
    const initial = initialThreeFieldsOnline();
    initialState = initial.state;
    secretsPayload = initial.secrets;
  } else {
    const openingFromOptions = parseOpeningSeat(gameOptions, maxPlayers);
    if (openingFromOptions === null) {
      return apiError("最初の手番の設定が正しくありません", 400);
    }
    initialState = createInitialState(room.game_slug, gameOptions, maxPlayers);
    if (room.game_slug === "jirai-glico") secretsPayload = initialJiraiSecrets();
  }

  const openingSeat =
    isOnlineSecretGame(room.game_slug)
      ? null
      : room.game_slug === "five-forms"
        ? turnSeatForState("five-forms", initialState as GameState)
        : initialCurrentPlayerSeat(room.game_slug, gameOptions, maxPlayers);

  // 状態・手札・ステータスを 1 トランザクションで書く。
  // 待機中・終局後の部屋だけが playing へ遷移するので、二重クリックでも 1 回しか始まらない。
  const started = await startRoomGameAtomic(db, {
    roomId: id,
    playerId: member.playerId,
    roundId: roundId ?? null,
    gameOptions: gameOptionsToStore,
    state: initialState,
    currentPlayer: openingSeat,
    secrets: isOnlineSecretGame(room.game_slug) ? secretsPayload : null,
  });

  if (!started.ok) {
    if (started.reason === "not-ready") {
      return NextResponse.json({ error: "全員の準備が揃っていません" }, { status: 409 });
    }
    if (started.reason === "not-startable") {
      return NextResponse.json({ error: "既に開始されています" }, { status: 409 });
    }
    if (isOnlineSecretGame(room.game_slug)) console.error("[rooms/start] secret game commit failed");
    else console.error("[rooms/start]", started.message);
    return NextResponse.json(
      {
        error: started.missingMigration
          ? REMATCH_READY_MIGRATION_HINT
          : "ゲーム状態の保存に失敗しました",
      },
      { status: started.missingMigration ? 503 : 500 }
    );
  }

  if (!isAutomatedBrowser(request)) {
    const countResult = await incrementPlayCount(db, room.game_slug);
    if (!countResult.ok) {
      console.error("[rooms/start] stats", countResult.message);
    }
  }

  return NextResponse.json({ ok: true });
}

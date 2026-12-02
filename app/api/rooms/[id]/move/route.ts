import { NextResponse } from "next/server";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { applyMove, type GameState, type MovePayload } from "@/lib/online/moves";
import { commitRoomMove } from "@/lib/online/room-commit";
import { ONLINE_HARDENING_MIGRATION_HINT } from "@/lib/online/room-schema";
import { stateConflictPayload } from "@/lib/online/move-sync";
import { applyOnlineMoveWithSecrets } from "@/lib/online/secret-move";
import { isOnlineSecretGame } from "@/lib/online/secret-games";
import { isOnlineGame } from "@/lib/online/types";
import {
  authenticateRoomMember,
  isRoomExpired,
  roomExpiredResponse,
} from "@/lib/online/room-member";

function conflictResponse(row: {
  state: unknown;
  version: number;
  current_player: number | null;
}) {
  return NextResponse.json(
    stateConflictPayload(row.version, row.state, row.current_player),
    { status: 409, headers: { "Cache-Control": "no-store" } }
  );
}

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;

  const limited = await enforceRoomRateLimit(db, request, "move");
  if (limited) return limited;

  const { id } = await params;

  let body: {
    move?: MovePayload;
    expectedVersion?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { move, expectedVersion } = body;
  if (!move) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const { data: room } = await db
    .from("rooms")
    .select("id, game_slug, status, game_options, expires_at")
    .eq("id", id)
    .maybeSingle();

  if (room && isRoomExpired(room.expires_at)) {
    return roomExpiredResponse();
  }

  if (!room || room.status !== "playing") {
    return NextResponse.json({ error: "Game is not in progress" }, { status: 409 });
  }

  if (!isOnlineGame(room.game_slug)) {
    return NextResponse.json({ error: "Unsupported game" }, { status: 400 });
  }

  // 席はトークンから決める（クライアントが送る playerId・席番号は信用しない）
  const member = await authenticateRoomMember(db, id, request);
  if (member instanceof Response) return member;
  const player = { seat_index: member.seatIndex };

  const { data: stateRow } = await db
    .from("room_state")
    .select("state, version, current_player")
    .eq("room_id", id)
    .single();

  if (!stateRow) {
    return NextResponse.json({ error: "Game state not found" }, { status: 404 });
  }

  const secretGame = isOnlineSecretGame(room.game_slug);

  if (
    !secretGame &&
    expectedVersion != null &&
    stateRow.version !== expectedVersion
  ) {
    return conflictResponse(stateRow);
  }

  const baseState = stateRow.state as GameState;

  if (secretGame) {
    const secretResult = await applyOnlineMoveWithSecrets(
      db,
      id,
      room.game_slug,
      expectedVersion,
      player.seat_index,
      move
    );
    if ("error" in secretResult) {
      const status =
        secretResult.error === "State conflict" ||
        secretResult.error === "Game is not in progress"
          ? 409
          : 400;
      return NextResponse.json({ error: secretResult.error }, { status });
    }
    return NextResponse.json({
      gameState: {
        state: secretResult.projectedState,
        version: secretResult.newVersion,
        currentPlayer: secretResult.currentPlayer,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  }

  const result = applyMove(
    room.game_slug,
    baseState,
    player.seat_index,
    move,
    room.game_options ?? undefined
  );

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  // 状態の更新と終局時の rooms.status = finished を同じトランザクションで行う
  const committed = await commitRoomMove(db, {
    roomId: id,
    expectedVersion: stateRow.version,
    state: result.state,
    currentPlayer: result.currentPlayer,
    finished: result.state.phase === "game-over",
  });

  if (!committed.ok) {
    if (committed.reason === "not-playing") {
      return NextResponse.json({ error: "Game is not in progress" }, { status: 409 });
    }
    if (committed.reason === "error") {
      console.error("[rooms/move]", committed.message);
      return NextResponse.json(
        {
          error: committed.missingMigration
            ? ONLINE_HARDENING_MIGRATION_HINT
            : "手の保存に失敗しました",
        },
        { status: committed.missingMigration ? 503 : 500 }
      );
    }
    const { data: latest } = await db
      .from("room_state")
      .select("state, version, current_player")
      .eq("room_id", id)
      .maybeSingle();
    if (!latest) {
      return NextResponse.json({ error: "Game state not found" }, { status: 404 });
    }
    return conflictResponse(latest);
  }

  return NextResponse.json({
    gameState: {
      state: result.state,
      version: committed.version,
      currentPlayer: result.currentPlayer,
    },
  });
}

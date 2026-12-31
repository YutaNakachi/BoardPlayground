import { NextResponse } from "next/server";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { applyMove, type GameState } from "@/lib/online/moves";
import { parseMoveRequest } from "@/lib/online/move-request";
import { commitRoomMove } from "@/lib/online/room-commit";
import { ONLINE_HARDENING_MIGRATION_HINT } from "@/lib/online/room-schema";
import { MOVE_CONFLICT_NOTICE, stateConflictPayload } from "@/lib/online/move-sync";
import { applyOnlineMoveWithSecrets } from "@/lib/online/secret-move";
import { isOnlineSecretGame } from "@/lib/online/secret-games";
import { isOnlineGame } from "@/lib/online/types";
import {
  authenticateRoomMember,
  isRoomExpired,
  roomExpiredResponse,
} from "@/lib/online/room-member";

const moveErrorMessages = new Map([
  ["State conflict", MOVE_CONFLICT_NOTICE],
  ["Invalid secret game state", "対戦情報を読み込めませんでした"],
  ["Invalid move type", "この対戦では使えない操作です"],
  ["Invalid move", "手の形式が正しくありません"],
  ["Illegal move", "その手は指せません"],
  ["Game is over", "対戦は終了しています"],
  ["Not your turn", "自分の手番ではありません"],
  ["Cell occupied", "そのマスは埋まっています"],
  ["Already rolled", "すでにサイコロを振っています"],
  ["Cannot roll now", "今はサイコロを振れません"],
  ["Cannot end turn", "今は手番を終えられません"],
  ["Cannot spin", "今は回転できません"],
  ["Illegal placement", "その位置には置けません"],
  ["Cannot pass", "今はパスできません"],
  ["Already committed", "すでに札を出しています"],
  ["Card not in hand", "その札は手札にありません"],
  ["Not committed", "まだ札を出していません"],
  ["Game state not found", "対戦の状態が見つかりません"],
  ["Game is not in progress", "対戦は進行中ではありません"],
  ["Secrets not found", "手札情報が見つかりません"],
  ["Invalid secrets", "手札情報が正しくありません"],
  ["Secret state required", "手札情報が必要です"],
  ["Not a secret game", "この対戦では使えない操作です"],
  ["Unsupported secret game", "この対戦では使えない操作です"],
]);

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

  const limiting = enforceRoomRateLimit(db, request, "move");
  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "リクエストの形式が正しくありません" }, { status: 400 });
  }

  const parsed = parseMoveRequest(body);
  if (!parsed) {
    return NextResponse.json({ error: "手の形式が正しくありません" }, { status: 400 });
  }
  const { move, expectedVersion } = parsed;

  // 1手の待ち時間を短くするため、確認に要る読み取りは同時に行う。判定の順序は変えない。
  // 古い状態を読んでも、保存時に room_commit_move が版と対局中かどうかを確かめる。
  // 席はトークンから決める（クライアントが送る playerId・席番号は信用しない）
  const [limited, { data: room }, member, { data: stateRow }] = await Promise.all([
    limiting,
    db.from("rooms").select("id, game_slug, status, game_options, expires_at, round_id").eq("id", id).maybeSingle(),
    authenticateRoomMember(db, id, request),
    db.from("room_state").select("state, version, current_player").eq("room_id", id).maybeSingle(),
  ]);
  if (limited) return limited;

  if (room && isRoomExpired(room.expires_at)) {
    return roomExpiredResponse();
  }

  if (!room || room.status !== "playing") {
    return NextResponse.json({ error: "対戦は進行中ではありません" }, { status: 409 });
  }

  if (!isOnlineGame(room.game_slug)) {
    return NextResponse.json({ error: "オンライン対戦に対応していないゲームです" }, { status: 400 });
  }

  if (member instanceof Response) return member;
  if (parsed.roundId !== undefined && parsed.roundId !== room.round_id) {
    return NextResponse.json({ error: "対局が変わりました。最新の盤面を確認してください。" }, { status: 409 });
  }
  const player = { seat_index: member.seatIndex };

  if (!stateRow) {
    return NextResponse.json({ error: "対戦の状態が見つかりません" }, { status: 404 });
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
      expectedVersion ?? undefined,
      player.seat_index,
      move
    );
    if ("error" in secretResult) {
      const status =
        secretResult.error === "State conflict" ||
        secretResult.error === "Game is not in progress"
          ? 409
          : 400;
      return NextResponse.json(
        { error: moveErrorMessages.get(secretResult.error) ?? secretResult.error },
        { status }
      );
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
    return NextResponse.json(
      { error: moveErrorMessages.get(result.error) ?? result.error },
      { status: 400 }
    );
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
      return NextResponse.json({ error: "対戦は進行中ではありません" }, { status: 409 });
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
      return NextResponse.json({ error: "対戦の状態が見つかりません" }, { status: 404 });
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

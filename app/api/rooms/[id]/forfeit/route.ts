import { NextResponse } from "next/server";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { canAbandon, isForfeitKind, supportsForfeit, withForfeit } from "@/lib/online/forfeit";
import type { GameState } from "@/lib/online/moves";
import { isRoundId } from "@/lib/online/rematch-ready";
import { hashPlayerToken, readPlayerTokenHeader } from "@/lib/online/player-token";
import { authenticateRoomMember } from "@/lib/online/room-member";
import { loadRoomSecrets } from "@/lib/online/room-secrets";
import { isOnlineSecretGame } from "@/lib/online/secret-games";

/** 相手の手と同時になったときに、最新の盤面で書き直す回数 */
const ATTEMPTS = 4;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** 投了（2人の対局だけ）・参加者が戻らないときの終了 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;
  const limited = await enforceRoomRateLimit(db, request, "forfeit");
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  if (!isRoundId(body?.roundId) || !isForfeitKind(body?.kind)) {
    return fail("対局を終える指定が正しくありません", 400);
  }

  const { id } = await params;
  const token = readPlayerTokenHeader(request);
  if (!token) return fail("部屋の参加情報がありません", 401);
  const member = await authenticateRoomMember(db, id, request);
  if (member instanceof Response) return member;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const { data: room } = await db
      .from("rooms")
      .select("game_slug, status, max_players, round_id")
      .eq("id", id)
      .maybeSingle();
    if (!room || room.status !== "playing" || room.round_id !== body.roundId) {
      return fail("対局は終了しています", 409);
    }
    if (!supportsForfeit(body.kind, room.max_players)) return fail("投了は2人の対局だけで使えます", 400);

    const secretGame = isOnlineSecretGame(room.game_slug);
    const [{ data: row }, secrets] = await Promise.all([
      db.from("room_state").select("state, version, updated_at").eq("room_id", id).maybeSingle(),
      secretGame ? loadRoomSecrets(db, id).catch(() => null) : null,
    ]);
    if (!row) return fail("対戦の状態が見つかりません", 404);
    const state = row.state as GameState;
    if (state.phase === "game-over") return fail("対局は終了しています", 409);
    if (secretGame && secrets?.version !== row.version) {
      await new Promise((resolve) => setTimeout(resolve, 60));
      continue;
    }
    if (body.kind === "abandoned" && !canAbandon(row.updated_at)) {
      return fail("最後の手から3分たつまでお待ちください", 409);
    }

    const { data, error } = await db.rpc("room_end_match", {
      p_room_id: id,
      p_round_id: body.roundId,
      p_token_hash: hashPlayerToken(token),
      p_abandoned: body.kind === "abandoned",
      p_expected_version: row.version,
      p_state: withForfeit(state, body.kind, member.seatIndex),
      p_secrets: secrets?.payload ?? null,
    });
    if (error) return fail("対局を終えられませんでした", 500);
    if (data === -2) return fail("不在と対局の停止がともに3分以上続いたときだけ終了できます", 409);
    if (data === -1) return fail("対局は終了しています", 409);
    if (data > 0) return NextResponse.json({ ok: true });
  }
  return fail("通信が混み合っています。もう一度お試しください", 409);
}

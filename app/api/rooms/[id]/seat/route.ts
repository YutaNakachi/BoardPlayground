import { NextResponse } from "next/server";
import { requireOnlineBackend } from "@/lib/api/require-online";
import { enforceRoomRateLimit } from "@/lib/online/api-rate-limit";
import { isRoundId } from "@/lib/online/rematch-ready";
import { hashPlayerToken, readPlayerTokenHeader } from "@/lib/online/player-token";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const backend = await requireOnlineBackend();
  if (backend instanceof Response) return backend;
  const { db } = backend;
  const limited = await enforceRoomRateLimit(db, request, "options");
  if (limited) return limited;
  const token = readPlayerTokenHeader(request);
  if (!token) return NextResponse.json({ ok: false }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!isRoundId(body?.roundId) || !Number.isInteger(body?.seat) || body.seat < 0 || body.seat > 4 ||
      (body.action !== "release" && body.action !== "takeover")) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const { id } = await params;
  const { data, error } = await db.rpc("room_manage_seat", {
    p_room_id: id,
    p_token_hash: hashPlayerToken(token),
    p_round_id: body.roundId,
    p_action: body.action,
    p_seat: body.seat,
  });
  if (error) return NextResponse.json({ ok: false }, { status: 503 });
  return NextResponse.json({ ok: data === true }, { status: data === true ? 200 : 409 });
}

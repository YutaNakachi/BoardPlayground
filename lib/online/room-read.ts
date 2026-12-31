import type { RoomPlayer } from "./types";
import { playerTokenMatches } from "./player-token";

export type RoomPlayerRow = {
  player_id: string;
  seat_index: number;
  display_name: string;
  token_hash?: string | null;
  presence?: RoomPlayer["presence"];
};

/** クライアントへ返す席情報。他人の playerId やトークンは含めない。 */
export type RoomPlayerView = {
  seatIndex: number;
  displayName: string;
  isMe: boolean;
  presence?: RoomPlayer["presence"];
};

/**
 * 名簿クエリの失敗を空配列にしない。
 * 失敗を空として 200 にすると、待機室の席が消える。
 */
export function rosterFromQuery(
  rows: RoomPlayerRow[] | null,
  failed: boolean,
  mySeat: number | null = null
): RoomPlayerView[] | null {
  if (failed) return null;
  return (rows ?? []).map((p) => ({
    seatIndex: p.seat_index,
    displayName: p.display_name,
    ...(p.presence ? { presence: p.presence } : {}),
    isMe: mySeat != null && p.seat_index === mySeat,
  }));
}

/** トークンに一致する席の行（なければ null） */
export function findRowByToken<T extends RoomPlayerRow>(
  rows: T[] | null | undefined,
  token: string | null
): T | null {
  if (!token || !rows) return null;
  return rows.find((row) => playerTokenMatches(token, row.token_hash)) ?? null;
}

/** ホストの playerId を席番号へ置き換える（playerId は返さない） */
export function hostSeatFromRows(
  rows: RoomPlayerRow[] | null | undefined,
  hostPlayerId: string | null | undefined
): number | null {
  if (!rows || !hostPlayerId) return null;
  return rows.find((row) => row.player_id === hostPlayerId)?.seat_index ?? null;
}

export type RoomRowForView = {
  id: string;
  code: string;
  game_slug: string;
  status: string;
  host_player_id: string;
  max_players: number | null;
  game_options?: unknown;
  round_id?: string;
  rematch_ready_seats?: number[];
};

/** API が返す部屋情報（RoomInfo 相当）。playerId は含めない。 */
export function buildRoomView(
  room: RoomRowForView,
  roster: RoomPlayerView[],
  rows: RoomPlayerRow[] | null,
  mySeat: number | null
) {
  return {
    id: room.id,
    code: room.code,
    gameSlug: room.game_slug,
    status: room.status,
    hostSeat: hostSeatFromRows(rows, room.host_player_id),
    mySeat,
    maxPlayers: room.max_players ?? 2,
    gameOptions: (room.game_options as Record<string, unknown> | null) ?? {},
    players: roster,
    ...(room.round_id
      ? { roundId: room.round_id, rematchReadySeats: room.rematch_ready_seats ?? [] }
      : {}),
  };
}

export function isTransientDbError(error: {
  message?: string;
  code?: string;
} | null): boolean {
  if (!error) return false;
  const message = error.message ?? "";
  if (
    /fetch failed|timeout|timed out|ECONNRESET|EAI_AGAIN|502|503|504|upstream|schema cache/i.test(
      message
    )
  ) {
    return true;
  }
  return error.code === "57014" || error.code === "PGRST000" || error.code === "PGRST301";
}

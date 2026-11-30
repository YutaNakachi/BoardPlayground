import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingHardeningMigration } from "./room-schema";

/**
 * room_state / room_secrets / rooms.status を 1 トランザクションで書く（010 の RPC）。
 * 途中で失敗して「状態だけ進んで手札が古い」まま固まることを防ぐ。
 */

export type SecretsWrite =
  | { mode: "keep" }
  | { mode: "save"; payload: unknown }
  | { mode: "delete" };

type CommitOutcome =
  | { ok: true; version: number }
  | { ok: false; reason: "conflict" }
  | { ok: false; reason: "not-playing" };

export type CommitMoveResult =
  | CommitOutcome
  | { ok: false; reason: "error"; message: string; missingMigration: boolean };

/** room_commit_move の戻り値を解釈する（null = 競合、-1 = 対局中でない） */
export function interpretCommitMoveResult(data: unknown): CommitOutcome {
  if (data == null) return { ok: false, reason: "conflict" };
  const n = typeof data === "number" ? data : Number(data);
  if (!Number.isFinite(n)) return { ok: false, reason: "conflict" };
  if (n < 0) return { ok: false, reason: "not-playing" };
  return { ok: true, version: n };
}

export async function commitRoomMove(
  db: SupabaseClient,
  params: {
    roomId: string;
    expectedVersion: number;
    state: unknown;
    currentPlayer: number | null;
    finished: boolean;
    secrets?: SecretsWrite;
  }
): Promise<CommitMoveResult> {
  const secrets = params.secrets ?? { mode: "keep" };
  const { data, error } = await db.rpc("room_commit_move", {
    p_room_id: params.roomId,
    p_expected_version: params.expectedVersion,
    p_state: params.state,
    p_current_player: params.currentPlayer,
    p_finished: params.finished,
    p_secrets: secrets.mode === "save" ? secrets.payload : null,
    p_secrets_mode: secrets.mode,
  });
  if (error) {
    return {
      ok: false,
      reason: "error",
      message: error.message,
      missingMigration: isMissingHardeningMigration(error),
    };
  }
  return interpretCommitMoveResult(data);
}

export type StartGameResult =
  | { ok: true }
  | { ok: false; reason: "not-startable" }
  | { ok: false; reason: "not-ready" }
  | { ok: false; reason: "error"; message: string; missingMigration: boolean };

/**
 * 待機中・終局後の部屋だけ playing へ遷移し、初期状態（version 1）と秘密情報を書く。
 * 二重クリックなどで同時に呼ばれても 1 回だけ成功する。
 */
export async function startRoomGameAtomic(
  db: SupabaseClient,
  params: {
    roomId: string;
    playerId: string;
    roundId: string | null;
    gameOptions: unknown;
    state: unknown;
    currentPlayer: number | null;
    secrets: unknown | null;
  }
): Promise<StartGameResult> {
  const { data, error } = await db.rpc("room_start_game_with_ready", {
    p_room_id: params.roomId,
    p_player_id: params.playerId,
    p_round_id: params.roundId,
    p_game_options: params.gameOptions,
    p_state: params.state,
    p_current_player: params.currentPlayer,
    p_secrets: params.secrets,
  });
  if (error) {
    return {
      ok: false,
      reason: "error",
      message: error.message,
      missingMigration: isMissingHardeningMigration(error),
    };
  }
  if (data === "started") return { ok: true };
  return { ok: false, reason: data === "not-ready" ? "not-ready" : "not-startable" };
}

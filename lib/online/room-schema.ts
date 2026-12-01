type DbError = { message?: string; code?: string } | null;

/** rooms.game_options 列が未マイグレーションの DB かどうか */
export function isMissingGameOptionsColumn(error: DbError): boolean {
  if (!error) return false;
  const message = error.message?.toLowerCase() ?? "";
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    message.includes("game_options")
  );
}

export const ONLINE_HARDENING_MIGRATION_HINT =
  "データベースのマイグレーション（010_online_hardening.sql）が未適用です。";

export const REMATCH_READY_MIGRATION_HINT =
  "データベースのマイグレーション（011_online_rematch_ready.sql）が未適用です。";

/**
 * 010_online_hardening.sql が未適用の DB かどうか
 * （token_hash 列・room_commit_move などの関数が無い）。
 */
export function isMissingHardeningMigration(error: DbError): boolean {
  if (!error) return false;
  const message = error.message?.toLowerCase() ?? "";
  return (
    error.code === "42703" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST204" ||
    message.includes("token_hash") ||
    message.includes("room_commit_move") ||
    message.includes("room_start_game")
  );
}

/** 一意制約違反（部屋コード・席番号の衝突） */
export function isUniqueViolation(error: DbError): boolean {
  return error?.code === "23505";
}

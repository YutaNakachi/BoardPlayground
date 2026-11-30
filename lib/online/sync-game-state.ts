import type { GameState } from "./moves";

/**
 * 同一部屋での再戦時、version が 1 に戻る更新を前ゲームの終局状態より優先して適用する。
 * 再戦後に着手済み（currentVersion > 1）のときは遅延した version 1 を無視する。
 */
function isGameOverState(state: GameState | null): boolean {
  return state?.phase === "game-over";
}

function isActivePlayPhase(state: GameState): boolean {
  return (
    state.phase === "playing" ||
    state.phase === "placement" ||
    state.phase === "selecting"
  );
}

function isRematchStart(
  remoteVersion: number,
  remoteState: GameState,
  currentState: GameState | null
): boolean {
  return (
    remoteVersion === 1 &&
    isActivePlayPhase(remoteState) &&
    isGameOverState(currentState)
  );
}

/**
 * Realtime ブロードキャストは同じ部屋を知っている誰でも送れる（偽装できる）。
 * 中身の状態は使わず「API から取り直す合図」としてだけ扱う。
 * 手元と同じ version の合図だけは取り直さない（自分の手のこだまなど）。
 */
export function realtimeHintNeedsRefetch(
  payload: unknown,
  currentVersion: number
): boolean {
  const version =
    payload && typeof payload === "object"
      ? (payload as { version?: unknown }).version
      : undefined;
  if (typeof version !== "number" || !Number.isSafeInteger(version)) return true;
  return version !== currentVersion;
}

/**
 * postgres_changes の行（DB 由来）を検証して取り出す。形が崩れていれば null（取り直す）。
 */
export function parseRoomStateRow(row: unknown): {
  state: GameState;
  version: number;
  currentPlayer: number | null;
} | null {
  if (!row || typeof row !== "object") return null;
  const r = row as { state?: unknown; version?: unknown; current_player?: unknown };
  if (!r.state || typeof r.state !== "object") return null;
  if (typeof r.version !== "number" || !Number.isSafeInteger(r.version) || r.version < 0) {
    return null;
  }
  const currentPlayer =
    typeof r.current_player === "number" && Number.isInteger(r.current_player)
      ? r.current_player
      : null;
  return { state: r.state as GameState, version: r.version, currentPlayer };
}

/**
 * リモートの状態を適用するか。
 *
 * version は部屋全体で単調増加（migration 013 以降は再戦でも 1 に戻らない）なので、
 * 「今より大きい version だけ適用する」を唯一の規則にする。同じ・古い version は捨てる。
 *
 * 例外（移行期間の互換）: migration 013 適用前のサーバーは再戦時に version=1 から始めるため、
 * 終局表示中に「version=1 の進行中の状態」が来たときだけ再戦開始として受け入れる。
 */
export function shouldApplyRemoteGameVersion(
  remoteVersion: number,
  currentVersion: number,
  remoteState: GameState,
  currentState: GameState | null
): boolean {
  if (remoteVersion > currentVersion) return true;
  return (
    currentVersion > 1 && isRematchStart(remoteVersion, remoteState, currentState)
  );
}

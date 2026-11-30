import type { GameState } from "./moves";

function dotsBoxesDrawnEdgeCount(state: GameState | null): number | null {
  if (!state || !("edgeOwners" in state)) return null;
  const edgeOwners = (state as { edgeOwners?: Record<string, unknown> })
    .edgeOwners;
  if (!edgeOwners) return null;
  return Object.keys(edgeOwners).length;
}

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

export function shouldApplyRemoteGameVersion(
  remoteVersion: number,
  currentVersion: number,
  remoteState: GameState,
  currentState: GameState | null
): boolean {
  if (isRematchStart(remoteVersion, remoteState, currentState)) {
    return true;
  }

  if (isGameOverState(currentState) && isActivePlayPhase(remoteState)) {
    // 再戦 version=1 を取り逃しても、進行中の新対局（version < 前局）を取り込む
    if (remoteVersion < currentVersion) {
      return true;
    }
    return false;
  }

  const remoteEdges = dotsBoxesDrawnEdgeCount(remoteState);
  const currentEdges = dotsBoxesDrawnEdgeCount(currentState);

  if (remoteVersion >= currentVersion) {
    if (
      remoteEdges !== null &&
      currentEdges !== null &&
      remoteEdges < currentEdges
    ) {
      return false;
    }
    if (
      remoteVersion === currentVersion &&
      isGameOverState(currentState) &&
      isActivePlayPhase(remoteState)
    ) {
      return false;
    }
    return true;
  }

  if (isGameOverState(remoteState) && !isGameOverState(currentState)) {
    return true;
  }

  if (
    remoteEdges !== null &&
    currentEdges !== null &&
    remoteEdges > currentEdges
  ) {
    return true;
  }

  return false;
}

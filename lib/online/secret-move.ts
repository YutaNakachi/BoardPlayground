import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyKingAndSpyOnlineMove,
  parseKingAndSpySecrets,
} from "./king-and-spy-online";
import type { GameState, MovePayload } from "./moves";
import { projectGameStateForSeat } from "./project-state";
import { commitRoomMove } from "./room-commit";
import { loadRoomSecrets } from "./room-secrets";
import { isOnlineSecretGame } from "./secret-games";

const CAS_ATTEMPTS = 6;

/**
 * 同時確定でも後着が先着を消さないよう、room_state.version で直列化する。
 * 期待バージョンが古くても、席が未確定なら最新状態へ確定を載せる。
 * 状態と手札（room_secrets）は room_commit_move で同じトランザクションに書くため、
 * 片方だけ進んで version がずれたまま固まることはない。
 */
async function commitKingAndSpySerialized(
  db: SupabaseClient,
  roomId: string,
  seatIndex: number,
  move: MovePayload
): Promise<
  | {
      publicState: GameState;
      projectedState: GameState;
      currentPlayer: number | null;
      newVersion: number;
      finished: boolean;
    }
  | { error: string }
> {
  let lastError = "State conflict";
  let mismatches = 0;

  for (let attempt = 0; attempt < CAS_ATTEMPTS; attempt++) {
    const { data: stateRow, error: stateError } = await db
      .from("room_state")
      .select("state, version")
      .eq("room_id", roomId)
      .single();

    if (stateError || !stateRow) {
      return { error: "Game state not found" };
    }

    const secretsRow = await loadRoomSecrets(db, roomId);
    if (!secretsRow) {
      return { error: "Secrets not found" };
    }

    if (secretsRow.version !== stateRow.version) {
      // 読み取りの合間に他席の確定が入ると一瞬ずれる（状態と手札は同時に書かれる）
      mismatches++;
      await new Promise((resolve) => setTimeout(resolve, 40));
      continue;
    }

    let secrets;
    try {
      secrets = parseKingAndSpySecrets(secretsRow.payload);
    } catch {
      return { error: "Invalid secrets" };
    }

    const result = applyKingAndSpyOnlineMove(
      stateRow.state as import("@/lib/play/king-and-spy/types").KingAndSpyPublicState,
      secrets,
      seatIndex,
      move
    );
    if ("error" in result) {
      return { error: result.error };
    }

    const finished = result.state.phase === "game-over";
    const committed = await commitRoomMove(db, {
      roomId,
      expectedVersion: stateRow.version,
      state: result.state,
      currentPlayer: null,
      finished,
      secrets: finished
        ? { mode: "delete" }
        : { mode: "save", payload: result.secrets },
    });

    if (!committed.ok) {
      if (committed.reason === "conflict") {
        lastError = "State conflict";
        continue;
      }
      if (committed.reason === "not-playing") {
        return { error: "Game is not in progress" };
      }
      console.error("[rooms/move] king-and-spy commit", committed.message);
      return { error: "手の保存に失敗しました" };
    }
    const newVersion = committed.version;
    const projected = projectGameStateForSeat(
      "king-and-spy",
      result.state,
      finished ? null : result.secrets,
      seatIndex
    );
    return {
      publicState: result.state,
      projectedState: projected,
      currentPlayer: null,
      newVersion,
      finished,
    };
  }

  if (mismatches === CAS_ATTEMPTS) {
    // 010 以前の非原子的な書き込みで残ったずれ。この部屋では続行できない
    return {
      error: "手札情報の同期が崩れています。お手数ですが部屋を作り直してください",
    };
  }
  return { error: lastError };
}

export async function applyOnlineMoveWithSecrets(
  db: SupabaseClient,
  roomId: string,
  slug: string,
  _publicState: GameState,
  _stateVersion: number,
  seatIndex: number,
  move: MovePayload
): Promise<
  | {
      publicState: GameState;
      projectedState: GameState;
      currentPlayer: number | null;
      newVersion: number;
      finished: boolean;
    }
  | { error: string }
> {
  if (!isOnlineSecretGame(slug)) {
    return { error: "Not a secret game" };
  }

  if (slug === "king-and-spy") {
    return commitKingAndSpySerialized(db, roomId, seatIndex, move);
  }

  return { error: "Unsupported secret game" };
}

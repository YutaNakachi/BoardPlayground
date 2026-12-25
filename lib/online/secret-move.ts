import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyKingAndSpyOnlineMove,
  parseKingAndSpySecrets,
} from "./king-and-spy-online";
import { acceptNumberReadVersion, applyNumberReadOnlineMove, type NumberReadOnlineState } from "./move-adapters/number-read";
import { applyMonkMemoryOnlineMove, type MonkMemoryOnlineState } from "./move-adapters/monk-memory";
import { applyLimitedElementOnlineMove, type LimitedElementOnlineState } from "./move-adapters/limited-element";
import { applyJiraiGlicoOnlineMove, type JiraiGlicoOnlineState } from "./move-adapters/jirai-glico";
import { applyThreeFieldsOnlineMove, type ThreeFieldsOnlineState } from "./move-adapters/three-fields";
import {
  applyDeclareRaceOnlineMove,
  parseDeclareRaceSecrets,
  type DeclareRaceOnlineState,
} from "./move-adapters/declare-race";
import type { GameState, MovePayload } from "./moves";
import { projectGameStateForSeat } from "./project-state";
import { commitRoomMove } from "./room-commit";
import { loadRoomSecrets } from "./room-secrets";
import { isOnlineSecretGame, type OnlineSecretGameSlug } from "./secret-games";

const CAS_ATTEMPTS = 6;

// 同じ勝負で相手が先に確定した場合だけ、1つ前の版からの送信を許可する。
export function acceptSimultaneousMoveVersion(
  expected: number | undefined, version: number, ready: readonly boolean[], seat: number,
): boolean {
  return (seat === 0 || seat === 1) && (
    expected === version ||
    (expected === version - 1 && !ready[seat] && ready[1 - seat] === true)
  );
}

/**
 * 同時確定でも後着が先着を消さないよう、room_state.version で直列化する。
 * 期待バージョンが古くても、席が未確定なら最新状態へ確定を載せる。
 * 状態と手札（room_secrets）は room_commit_move で同じトランザクションに書くため、
 * 片方だけ進んで version がずれたまま固まることはない。
 */
async function commitSecretMoveSerialized(
  db: SupabaseClient,
  roomId: string,
  slug: OnlineSecretGameSlug,
  expectedVersion: number | undefined,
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
    // 同時に読む。間に他席の確定が入って版がずれたときは、下で読み直す
    const [{ data: stateRow, error: stateError }, secretsRow] = await Promise.all([
      db.from("room_state").select("state, version").eq("room_id", roomId).single(),
      loadRoomSecrets(db, roomId).catch(() => null),
    ]);

    if (stateError || !stateRow) {
      return { error: "Game state not found" };
    }

    if (!secretsRow) {
      return { error: "Secrets not found" };
    }

    if (secretsRow.version !== stateRow.version) {
      // 読み取りの合間に他席の確定が入ると一瞬ずれる（状態と手札は同時に書かれる）
      mismatches++;
      await new Promise((resolve) => setTimeout(resolve, 40));
      continue;
    }

    let result;
    try {
      if (slug === "number-read") {
        const state = stateRow.state as NumberReadOnlineState;
        if (!acceptNumberReadVersion(expectedVersion, stateRow.version, state)) return { error: "State conflict" };
        result = applyNumberReadOnlineMove(state, secretsRow.payload as Parameters<typeof applyNumberReadOnlineMove>[1], seatIndex, move);
      } else if (slug === "monk-memory") {
        const state = stateRow.state as MonkMemoryOnlineState;
        const valid = move.type === "monk-advance"
          ? acceptSimultaneousMoveVersion(expectedVersion, stateRow.version, state.committedReady, seatIndex)
          : expectedVersion === stateRow.version;
        if (!valid) return { error: "State conflict" };
        result = applyMonkMemoryOnlineMove(state, secretsRow.payload as Parameters<typeof applyMonkMemoryOnlineMove>[1], seatIndex, move);
      } else if (slug === "king-and-spy") {
        result = applyKingAndSpyOnlineMove(
          stateRow.state as import("@/lib/play/king-and-spy/types").KingAndSpyPublicState,
          parseKingAndSpySecrets(secretsRow.payload),
          seatIndex,
          move
        );
      } else if (slug === "declare-race") {
        if (expectedVersion !== stateRow.version) return { error: "State conflict" };
        result = applyDeclareRaceOnlineMove(
          stateRow.state as DeclareRaceOnlineState,
          parseDeclareRaceSecrets(secretsRow.payload),
          seatIndex,
          move
        );
      } else {
        const state = stateRow.state as JiraiGlicoOnlineState | LimitedElementOnlineState | ThreeFieldsOnlineState;
        if (!acceptSimultaneousMoveVersion(expectedVersion, stateRow.version, state.committedReady, seatIndex)) {
          return { error: "State conflict" };
        }
        result = slug === "jirai-glico"
          ? applyJiraiGlicoOnlineMove(
              state as JiraiGlicoOnlineState, secretsRow.payload as Parameters<typeof applyJiraiGlicoOnlineMove>[1], seatIndex, move
            )
          : slug === "three-fields"
            ? applyThreeFieldsOnlineMove(
                state as ThreeFieldsOnlineState, secretsRow.payload as Parameters<typeof applyThreeFieldsOnlineMove>[1], seatIndex, move
              )
            : applyLimitedElementOnlineMove(
                state as LimitedElementOnlineState, secretsRow.payload as Parameters<typeof applyLimitedElementOnlineMove>[1], seatIndex, move
              );
      }
    } catch {
      return { error: "Invalid secret game state" };
    }
    if ("error" in result) {
      return { error: result.error };
    }

    const finished = result.state.phase === "game-over";
    const discardSecrets = finished && (slug === "king-and-spy" || slug === "monk-memory" || slug === "number-read" || slug === "declare-race");
    const committed = await commitRoomMove(db, {
      roomId,
      expectedVersion: stateRow.version,
      state: result.state,
      currentPlayer: null,
      finished,
      secrets: discardSecrets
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
      console.error("[rooms/move] secret game commit failed");
      return { error: "手の保存に失敗しました" };
    }
    const newVersion = committed.version;
    const projected = projectGameStateForSeat(
      slug,
      result.state,
      discardSecrets ? null : result.secrets,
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
  expectedVersion: number | undefined,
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

  return commitSecretMoveSerialized(db, roomId, slug, expectedVersion, seatIndex, move);
}

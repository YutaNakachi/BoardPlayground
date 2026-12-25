import { projectKingAndSpyForSeat } from "@/lib/play/king-and-spy/state";
import type {
  KingAndSpyPublicState,
  KingAndSpySecrets,
  KingAndSpyViewState,
} from "@/lib/play/king-and-spy/types";
import { projectNumberRead, type NumberReadOnlineState } from "./move-adapters/number-read";
import { projectLimitedElement, type LimitedElementOnlineState } from "./move-adapters/limited-element";
import { projectJiraiGlico, type JiraiGlicoOnlineState } from "./move-adapters/jirai-glico";
import { projectThreeFields, type ThreeFieldsOnlineState } from "./move-adapters/three-fields";
import { projectDeclareRace, type DeclareRaceOnlineState } from "./move-adapters/declare-race";
import { readForfeit, stateBeforeForfeit } from "./forfeit";
import { isOnlineSecretGame } from "./secret-games";
import type { GameState } from "./moves";

export function projectGameStateForSeat(
  slug: string,
  state: GameState,
  secretsPayload: unknown | null,
  seatIndex: number
): GameState {
  const forfeit = readForfeit(state);
  if (!forfeit) return projectForSeat(slug, state, secretsPayload, seatIndex);
  // 途中終了は、直前の局面のまま投影してから終了の印を戻す（各ゲームの投影は知らない項目を落とすため）
  const view = projectForSeat(slug, stateBeforeForfeit(state, forfeit), secretsPayload, seatIndex);
  return { ...view, phase: "game-over", forfeit } as unknown as GameState;
}

function projectForSeat(
  slug: string,
  state: GameState,
  secretsPayload: unknown | null,
  seatIndex: number
): GameState {
  if (!isOnlineSecretGame(slug)) {
    return state;
  }
  if (slug === "number-read") {
    return projectNumberRead(state as NumberReadOnlineState, secretsPayload as Parameters<typeof projectNumberRead>[1], seatIndex);
  }
  if (slug === "limited-element") {
    return projectLimitedElement(state as LimitedElementOnlineState, secretsPayload as Parameters<typeof projectLimitedElement>[1], seatIndex);
  }
  if (slug === "jirai-glico") {
    return projectJiraiGlico(state as JiraiGlicoOnlineState, secretsPayload as Parameters<typeof projectJiraiGlico>[1], seatIndex);
  }
  if (slug === "three-fields") {
    return projectThreeFields(state as ThreeFieldsOnlineState, secretsPayload as Parameters<typeof projectThreeFields>[1], seatIndex);
  }
  if (slug === "declare-race") {
    return projectDeclareRace(state as DeclareRaceOnlineState, secretsPayload as Parameters<typeof projectDeclareRace>[1], seatIndex);
  }
  if (slug === "king-and-spy") {
    const secrets = secretsPayload as KingAndSpySecrets | null;
    return projectKingAndSpyForSeat(
      state as KingAndSpyPublicState,
      secrets,
      seatIndex as 0 | 1
    ) as GameState;
  }
  return state;
}

export function isKingAndSpyViewState(
  state: GameState
): state is KingAndSpyViewState {
  return (
    typeof state === "object" &&
    state !== null &&
    "kingRoleSeat" in state &&
    "myHand" in state &&
    Array.isArray(state.myHand)
  );
}

/** 手札投影が無い公開状態でも、席付きの表示用状態にする（終局後に secrets を消したとき） */
export function coerceKingAndSpyView(
  state: GameState,
  seatIndex: number
): KingAndSpyViewState | null {
  if (typeof state !== "object" || state === null) return null;
  if (!("kingRoleSeat" in state) || !("scores" in state)) return null;
  const seat: 0 | 1 = seatIndex === 1 ? 1 : 0;
  if (isKingAndSpyViewState(state)) {
    return state;
  }
  return projectKingAndSpyForSeat(
    state as KingAndSpyPublicState,
    null,
    seat
  );
}

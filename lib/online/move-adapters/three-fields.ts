import {
  CARD_VALUES,
  FIELD_COUNT,
  createThreeFields,
  isLegalPlacement,
  nextBattle,
  submitPlacement,
  type Placement,
  type ThreeFieldsState,
} from "@/lib/play/three-fields";
import type { MoveAdapter, MovePayload } from "../move-types";

export type ThreeFieldsOnlineState = Pick<ThreeFieldsState, "battle" | "round" | "hands" | "revealed" | "results"> & {
  phase: "playing" | "game-over";
  committedReady: [boolean, boolean];
  /** 自動で次の戦へ進んだあとも、直前の戦の公開札を見せる */
  lastBattle: { battle: number; revealed: [Placement[], Placement[]] } | null;
  myPending?: Placement;
};

type Secrets = { pending: ThreeFieldsState["pending"] };

function split(
  state: ThreeFieldsState, lastBattle: ThreeFieldsOnlineState["lastBattle"],
): { state: ThreeFieldsOnlineState; secrets: Secrets } {
  const { battle, round, hands, revealed, results, pending } = state;
  return {
    state: {
      phase: state.step === "over" ? "game-over" : "playing",
      battle, round, hands, revealed, results, lastBattle,
      committedReady: [pending[0] !== null, pending[1] !== null],
    },
    secrets: { pending },
  };
}

export function initialThreeFieldsOnline() {
  return split(createThreeFields(), null);
}

export const threeFieldsAdapter: MoveAdapter = {
  create: () => initialThreeFieldsOnline().state,
};

export function projectThreeFields(
  state: ThreeFieldsOnlineState, secrets: Secrets | null, seat: number,
): ThreeFieldsOnlineState {
  const { phase, battle, round, hands, revealed, results, committedReady, lastBattle } = state;
  const publicView = { phase, battle, round, hands, revealed, results, committedReady, lastBattle };
  const pending = seat === 0 || seat === 1 ? secrets?.pending[seat] : null;
  return pending ? { ...publicView, myPending: pending } : publicView;
}

function isPlacementPayload(value: unknown): value is Placement {
  return Array.isArray(value) && value.length === FIELD_COUNT &&
    value.every((card) => (CARD_VALUES as readonly unknown[]).includes(card)) &&
    new Set(value).size === FIELD_COUNT;
}

export function applyThreeFieldsOnlineMove(
  state: ThreeFieldsOnlineState, secrets: Secrets, seat: number, move: MovePayload,
): { state: ThreeFieldsOnlineState; secrets: Secrets } | { error: string } {
  if (seat !== 0 && seat !== 1) return { error: "この対局には参加していません" };
  if (move.type !== "three-fields-place" || !isPlacementPayload(move.placement)) {
    return { error: "1〜9の別々の札を3つの場に1枚ずつ置いてください" };
  }
  if (state.phase === "game-over") return { error: "対局はすでに終了しています" };
  if (state.committedReady[seat]) return { error: "この回の置き方はすでに確定しています" };
  if (!isLegalPlacement(state.hands[seat], move.placement)) return { error: "手元に残っている札だけ置けます" };

  const full: ThreeFieldsState = {
    battle: state.battle,
    round: state.round,
    step: "place",
    hands: state.hands,
    revealed: state.revealed,
    pending: secrets.pending,
    results: state.results,
  };
  const next = submitPlacement(full, seat, move.placement);
  if (!next) return { error: "その置き方はできません" };
  if (next.step !== "battle-end") return split(next, state.lastBattle);
  // 戦の区切りは待たずに次の戦へ進める。結果は results と lastBattle で見せる
  const advanced = nextBattle(next);
  if (!advanced) return { error: "次の戦へ進めません" };
  return split(advanced, { battle: next.battle, revealed: next.revealed });
}

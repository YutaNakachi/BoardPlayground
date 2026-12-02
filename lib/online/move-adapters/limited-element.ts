import { createLimitedElement, commitAndResolve, getPublicBoard } from "@/lib/play/limited-element/state";
import { ELEMENT_KINDS, type ElementHand, type LimitedElementState } from "@/lib/play/limited-element/types";
import type { MoveAdapter, MovePayload } from "../move-types";

export type LimitedElementOnlineState = Pick<
  LimitedElementState,
  "phase" | "round" | "maxRounds" | "activePair" | "result" | "lastReveal"
> & {
  players: { stars: number; eliminated: boolean }[];
  totals: ElementHand;
  committedReady: [boolean, boolean];
  myHand?: ElementHand;
};

type Secrets = {
  hands: ElementHand[];
  commits: LimitedElementState["commits"];
};

function split(state: LimitedElementState): { state: LimitedElementOnlineState; secrets: Secrets } {
  const { phase, round, maxRounds, activePair, result, lastReveal } = state;
  return {
    state: {
      phase, round, maxRounds, activePair, result, lastReveal,
      players: state.players.map(({ stars, eliminated }) => ({ stars, eliminated })),
      totals: getPublicBoard(state),
      committedReady: [state.commits[0] !== undefined, state.commits[1] !== undefined],
    },
    secrets: { hands: state.players.map(({ hand }) => hand), commits: state.commits },
  };
}

export function initialLimitedElementOnline() {
  return split(createLimitedElement("duel"));
}

export const limitedElementAdapter: MoveAdapter = {
  create: () => initialLimitedElementOnline().state,
};

export function projectLimitedElement(
  state: LimitedElementOnlineState, secrets: Secrets | null, seat: number,
): LimitedElementOnlineState {
  const { phase, round, maxRounds, activePair, result, lastReveal, totals, committedReady } = state;
  const publicView = {
    phase, round, maxRounds, activePair, result, lastReveal, totals, committedReady,
    players: state.players.map(({ stars, eliminated }) => ({ stars, eliminated })),
  };
  const hand = seat === 0 || seat === 1 ? secrets?.hands[seat] : undefined;
  return hand ? { ...publicView, myHand: hand } : publicView;
}

export function applyLimitedElementOnlineMove(
  state: LimitedElementOnlineState, secrets: Secrets, seat: number, move: MovePayload,
): ReturnType<typeof split> | { error: string } {
  if (seat !== 0 && seat !== 1) return { error: "Invalid seat" };
  if (state.phase !== "selecting" || state.committedReady[seat]) {
    return { error: "Cannot submit a card now" };
  }
  if (move.type !== "limited-element-commit" || !ELEMENT_KINDS.includes(move.kind)) {
    return { error: "Invalid card" };
  }
  // ローカルの選択席は端末の受け渡し用。オンラインでは未確定ならどちらの席からでも送れる。
  const full: LimitedElementState = {
    ...state,
    mode: "duel",
    players: state.players.map(({ stars, eliminated }, i) => ({ stars, eliminated, hand: secrets.hands[i] })),
    pendingPairs: [],
    byeSeat: null,
    commits: secrets.commits,
    selectingSeat: seat,
  };
  const next = commitAndResolve(full, seat, move.kind);
  if (!next) return { error: "Card unavailable" };
  // 同期が次の確定まで飛んでも、直前の公開結果を受け取れるようにする。
  return split({ ...next, lastReveal: next.lastReveal ?? state.lastReveal });
}

import {
  HANDS,
  initialJiraiGlico,
  isValidMineSet,
  resolveJanken,
  withMines,
  type JankenHand,
  type JiraiGlicoState,
} from "@/lib/play/jirai-glico";
import type { MoveAdapter, MovePayload } from "../move-types";

export type JiraiGlicoOnlineState = Omit<JiraiGlicoState, "mines"> & {
  phase: "placement" | "playing" | "game-over";
  duelNumber: number;
  committedReady: [boolean, boolean];
  myMines?: number[];
};

type Secrets = {
  mines: [number[], number[]];
  hands: [JankenHand | null, JankenHand | null];
};

export function initialJiraiSecrets(): Secrets {
  return { mines: [[], []], hands: [null, null] };
}

function publicState(
  { positions, revealed, round, result, lastEvent }: JiraiGlicoState,
  phase: JiraiGlicoOnlineState["phase"],
  committedReady: [boolean, boolean],
  duelNumber = 0,
): JiraiGlicoOnlineState {
  return { positions, revealed, round, result, lastEvent, phase, committedReady, duelNumber };
}

export const jiraiGlicoAdapter: MoveAdapter = {
  create: () => publicState(initialJiraiGlico(), "placement", [false, false]),
};

export function projectJiraiGlico(
  state: JiraiGlicoOnlineState, secrets: Secrets | null, seat: number,
): JiraiGlicoOnlineState {
  const publicView = publicState({ ...state, mines: [[], []] }, state.phase, state.committedReady, state.duelNumber);
  if (seat !== 0 && seat !== 1) return publicView;
  return { ...publicView, myMines: secrets?.mines[seat] ?? [] };
}

export function applyJiraiGlicoOnlineMove(
  state: JiraiGlicoOnlineState, secrets: Secrets, seat: number, move: MovePayload,
): { state: JiraiGlicoOnlineState; secrets: Secrets } | { error: string } {
  if (seat !== 0 && seat !== 1) return { error: "この対局には参加していません" };
  if (state.phase === "game-over") return { error: "対局はすでに終了しています" };
  if (state.committedReady[seat]) {
    return { error: state.phase === "placement" ? "すでに地雷の配置を確定しています" : "すでに手を確定しています" };
  }

  const full = { ...state, mines: secrets.mines };
  const ready: [boolean, boolean] = [...state.committedReady];
  ready[seat] = true;
  if (state.phase === "placement") {
    if (move.type !== "jirai-mines" || !Array.isArray(move.steps) || !isValidMineSet(move.steps)) {
      return { error: "地雷は1〜45段の別々の段に3つ置いてください" };
    }
    const next = withMines(full, seat, move.steps);
    const bothReady = ready[0] && ready[1];
    return {
      state: publicState(next, bothReady ? "playing" : "placement", bothReady ? [false, false] : ready),
      secrets: { ...secrets, mines: next.mines },
    };
  }

  if (move.type !== "jirai-hand" || !HANDS.includes(move.hand)) {
    return { error: "その手は出せません" };
  }
  const hands: Secrets["hands"] = [...secrets.hands];
  hands[seat] = move.hand;
  if (hands[0] === null || hands[1] === null) {
    return { state: publicState(full, "playing", ready, state.duelNumber), secrets: { ...secrets, hands } };
  }
  const next = resolveJanken(full, hands[0], hands[1]);
  return {
    state: publicState(next, next.result ? "game-over" : "playing", [false, false], state.duelNumber + 1),
    secrets: { ...secrets, hands: [null, null] },
  };
}

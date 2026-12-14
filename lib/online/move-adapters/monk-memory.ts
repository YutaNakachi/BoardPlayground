import {
  advance, canCall, finished, reveal, startMemory, type Card, type MemoryGame,
} from "@/lib/play/monk-memory";
import type { MoveAdapter, MovePayload } from "../move-types";

export type MonkMemoryOnlineState = Omit<MemoryGame, "cards" | "calling"> & {
  phase: "playing" | "game-over";
  cards: (Card | "hidden" | null)[];
  canCall: boolean;
  committedReady: [boolean, boolean];
};

type Secrets = Pick<MemoryGame, "cards">;

// 配置は room_secrets にのみ保存。表にした札と除去済みの位置は両席で共通。
function split(game: MemoryGame): { state: MonkMemoryOnlineState; secrets: Secrets } {
  const { cards, player, scores, pot, calls, open, outcome } = game;
  const over = finished(game);
  return {
    state: {
      player, scores, pot, calls, open, outcome,
      phase: over ? "game-over" : "playing",
      cards: cards.map((card, i) => !card || open.includes(i) || over ? card : "hidden"),
      canCall: canCall(game),
      committedReady: [false, false],
    },
    secrets: { cards },
  };
}

export function initialMonkMemoryOnline(firstPlayer = 0) {
  return split({ ...startMemory(), player: firstPlayer });
}

export const monkMemoryAdapter: MoveAdapter = {
  create: ({ firstPlayer }) => initialMonkMemoryOnline(firstPlayer).state,
};

export function applyMonkMemoryOnlineMove(
  state: MonkMemoryOnlineState, secrets: Secrets, seat: number, move: MovePayload,
): ReturnType<typeof split> | { error: string } {
  if (seat !== 0 && seat !== 1) return { error: "この対局には参加していません" };
  if (state.phase !== "playing") return { error: "Game is over" };
  const { player, scores, pot, calls, open, outcome } = state;
  const game: MemoryGame = { cards: secrets.cards, player, scores, pot, calls, open, outcome, calling: false };
  if (move.type === "monk-advance") {
    // 相手が確認する前に札を閉じると、通信の遅い席だけ札を見逃してしまう。
    if (!outcome || state.committedReady[seat]) return { error: "いまは確認できません" };
    if (state.committedReady[1 - seat]) return split(advance(game));
    const committedReady: [boolean, boolean] = [seat === 0, seat === 1];
    return { state: { ...state, committedReady }, secrets };
  }
  if (player !== seat) return { error: "Not your turn" };
  if (move.type !== "monk-reveal" || !Number.isInteger(move.index) ||
      typeof move.call !== "boolean" || state.cards[move.index] !== "hidden" || outcome) {
    return { error: "その札はめくれません" };
  }
  if (move.call && !canCall(game)) return { error: "いまは坊主宣言できません" };
  const choice = { ...game, calling: move.call };
  const next = reveal(choice, move.index);
  if (next === choice) return { error: "その札はめくれません" };
  return split(next);
}

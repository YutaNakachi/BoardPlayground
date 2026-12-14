import { advance, commit, startMatch, type Match } from "@/lib/play/number-read";
import type { MoveAdapter, MovePayload } from "../move-types";
import { numberReadOptions } from "../player-count";

export type NumberReadOnlineState = Match & {
  phase: "playing" | "game-over";
  claims: Record<number, boolean>;
  committedReady: boolean[];
  // 現在の入力段階で受け付けた人数。前段階の古い送信を拒否するために使う。
  submissions: number;
};

type Secrets = { seats: Match["seats"] };

function split(game: Match, count: number, advanced: number[] = []) {
  const { seats, final, result, redraw } = game;
  const phase = result?.winners ? "game-over" : result ? "reveal" : redraw !== undefined
    ? "redraw" : final && seats.some(s => !s.card) ? "claim" : "vote";
  const claims: Record<number, boolean> = {};
  const committedReady = Array<boolean>(count).fill(true);
  const alive = result?.rows.filter(s => !s.cpu && s.life > 0) ?? [];
  let submissions = 0;
  const publicSeats = seats.map(({ id, cpu, life, stars, wins, distance, bluff, last, card, vote }) => {
    if (phase === "vote" && card) claims[id] = card.high;
    if (!cpu) {
      if (phase === "vote" || phase === "claim") {
        committedReady[id] = phase === "vote" ? vote !== undefined : !!card;
        if (committedReady[id]) submissions++;
      } else if (phase === "redraw") {
        committedReady[id] = id !== redraw;
      } else if (phase === "reveal" && (!alive.length || alive.some(p => p.id === id))) {
        committedReady[id] = advanced.includes(id);
        if (committedReady[id]) submissions++;
      }
    }
    return { id, cpu, life, stars, wins, distance, bluff, last };
  });
  const state: NumberReadOnlineState = {
    phase: result?.winners ? "game-over" : "playing", claims, committedReady, submissions, seats: publicSeats,
    cards: game.cards, round: game.round, history: game.history, redraw, final, result,
  };
  return { state, secrets: { seats } };
}

export function initialNumberReadOnline(count: number, finalOnly: boolean) {
  if (count < 2) throw new Error("Invalid seat count");
  return split(startMatch(count, finalOnly), count);
}

export const numberReadAdapter: MoveAdapter = {
  create: ({ gameOptions, maxPlayers }) => {
    const opts = numberReadOptions(gameOptions);
    return initialNumberReadOnline(maxPlayers ?? opts?.playerCount ?? 2, opts?.finalOnly ?? false).state;
  },
};

export function projectNumberRead(state: NumberReadOnlineState, secrets: Secrets | null, seat: number) {
  // 必ず公開項目から再構成し、認証済みの自席だけに入力内容を戻す。
  const mine = secrets?.seats.find(s => !s.cpu && s.id === seat);
  const seats = state.seats.map(({ id, cpu, life, stars, wins, distance, bluff, last }) => {
    const player = { id, cpu, life, stars, wins, distance, bluff, last };
    return mine?.id === id ? { ...player, hand: mine.hand, card: mine.card, vote: mine.vote } : player;
  });
  return { ...state, seats };
}

// 同じ段階の別の席が送った分だけ版のずれを許す。宣言・投票・結果確認ごとにリセット。
export function acceptNumberReadVersion(
  expected: number | undefined, version: number, state: NumberReadOnlineState,
) {
  return expected !== undefined && expected <= version && expected >= version - state.submissions;
}

export function applyNumberReadOnlineMove(
  state: NumberReadOnlineState, secrets: Secrets, seat: number, move: MovePayload,
): ReturnType<typeof split> | { error: string } {
  if (move.type !== "number-read" || !move.action || state.committedReady[seat] !== false ||
      !Number.isInteger(seat) || state.phase === "game-over") return { error: "Invalid move" };
  const count = state.committedReady.length;
  const game: Match = { ...state, seats: secrets.seats };
  if (state.result) {
    if (move.action.kind !== "advance") return { error: "Invalid move" };
    const ready = state.committedReady.map((done, id) => done || id === seat);
    if (ready.every(Boolean)) return split(advance(game), count);
    return split(game, count, ready.flatMap((done, id) => done ? [id] : []));
  }
  if (move.action.kind === "advance") return { error: "Invalid move" };
  const next = commit(game, seat, move.action, true);
  return next === game ? { error: "Invalid move" } : split(next, count);
}

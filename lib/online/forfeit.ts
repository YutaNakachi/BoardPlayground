import type { GameState } from "./moves";

/**
 * 対局の途中終了。全ゲーム共通で、盤面はそのまま残して「終局」の印だけを付ける。
 * - resign: seat が投了した（相手の勝ち）
 * - abandoned: 相手が戻らず、seat が対局を終えた（勝敗なし）
 */
export type ForfeitKind = "resign" | "abandoned";
export type Forfeit = {
  kind: ForfeitKind;
  seat: number;
  /** 終わる直前の局面。盤面の表示に使う */
  phase: string;
};

/** 相手の接続が切れ、手も進まないまま、この時間が過ぎたら対局を終えられる */
export const ABANDON_AFTER_MS = 3 * 60_000;

export function supportsForfeit(kind: ForfeitKind, maxPlayers: number): boolean {
  return maxPlayers === 2 || (kind === "abandoned" && maxPlayers > 2);
}

export function isForfeitKind(value: unknown): value is ForfeitKind {
  return value === "resign" || value === "abandoned";
}

export function canAbandon(lastMoveAt: string, now = Date.now()): boolean {
  const last = new Date(lastMoveAt).getTime();
  return Number.isFinite(last) && now - last >= ABANDON_AFTER_MS;
}

export function withForfeit(state: GameState, kind: ForfeitKind, seat: number): GameState {
  return { ...state, phase: "game-over", forfeit: { kind, seat, phase: state.phase } } as unknown as GameState;
}

export function readForfeit(state: GameState | null): Forfeit | null {
  const forfeit = (state as { forfeit?: Forfeit } | null)?.forfeit;
  return state?.phase === "game-over" && forfeit && isForfeitKind(forfeit.kind) ? forfeit : null;
}

/** 途中終了の印を外した、直前の盤面 */
export function stateBeforeForfeit(state: GameState, forfeit: Forfeit): GameState {
  const { forfeit: _forfeit, ...rest } = state as GameState & { forfeit?: Forfeit };
  return { ...rest, phase: forfeit.phase } as GameState;
}

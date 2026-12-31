import type { Forfeit, ForfeitKind } from "./forfeit";
import type { ReplayRoom } from "./result-replay";
import type { RoomPlayer } from "./types";

/**
 * オンライン対局を途中で終えるための操作と結果。
 * useOnlineRoom が書き、OnlineMatchFrame がゲーム画面の外側に表示する。
 * ゲームごとの画面を触らずに全ゲームで使えるよう、小さな外部ストアにしている。
 */
export type OnlineMatchControl = {
  players: RoomPlayer[];
  mySeat: number;
  /** 手が進むたびに変わる番号 */
  version: number;
  maxPlayers: number;
  /** 接続が確認できない席の一覧。空文字なら途中終了を提示しない。 */
  opponentAway: string;
  canAbandon: boolean;
  /** 手の送信中・終了の送信中 */
  busy: boolean;
  error: string | null;
  endMatch: (kind: ForfeitKind) => void;
  /** 途中終了したあとだけ入る */
  ended: { forfeit: Forfeit; online: ReplayRoom & { handleRematch: () => void } } | null;
};

let current: OnlineMatchControl | null = null;
const listeners = new Set<() => void>();

export function setOnlineMatchControl(next: OnlineMatchControl | null): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}

export const getOnlineMatchControl = () => current;
export const getServerOnlineMatchControl = () => null;

export function subscribeOnlineMatchControl(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

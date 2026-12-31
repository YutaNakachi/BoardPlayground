/**
 * オンライン対戦の接続状態の通知（Realtime Presence 由来）。
 * useOnlineRoom が書き、TurnBanner が notice として 1 行に連結して表示する。
 * ゲームごとの画面を触らずに出せるよう、小さな外部ストアにしている。
 */

export const SELF_OFFLINE_NOTICE = "オフラインです。接続が戻ると盤面を更新します";
export const CONNECTION_LOST_NOTICE = "ほかの参加者の接続を確認できません";

/** 切断と判定するまでの猶予（一瞬の再接続で点滅させない） */
export const CONNECTION_LOST_GRACE_MS = 5000;

let current: string | null = null;
const listeners = new Set<() => void>();

export function setOnlineConnectionNotice(next: string | null): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}

export function getOnlineConnectionNotice(): string | null {
  return current;
}

export function getServerOnlineConnectionNotice(): string | null {
  return null;
}

export function subscribeOnlineConnectionNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 名簿にいて Presence に居ない、自分以外の席 */
export function disconnectedSeats(
  rosterSeats: number[],
  presentSeats: Iterable<number>,
  mySeat: number
): number[] {
  const present = new Set(presentSeats);
  return rosterSeats.filter((seat) => seat !== mySeat && !present.has(seat));
}

/** 自分の接続と在席が確認できる場合だけ、ほかの参加者の不在を判定する。 */
export function awaySeatKey(
  rosterSeats: number[],
  presentSeats: number[] | undefined,
  mySeat: number,
  connected: boolean
): string {
  if (!connected || mySeat < 0 || !presentSeats?.includes(mySeat)) return "";
  return disconnectedSeats(rosterSeats, presentSeats, mySeat).sort((a, b) => a - b).join();
}

/** Presence の state（key → meta 配列）から席番号を集める */
export function seatsFromPresenceState(state: unknown): number[] {
  if (!state || typeof state !== "object") return [];
  const seats = new Set<number>();
  for (const metas of Object.values(state as Record<string, unknown>)) {
    if (!Array.isArray(metas)) continue;
    for (const meta of metas) {
      const seat = (meta as { seat?: unknown } | null)?.seat;
      if (typeof seat === "number" && Number.isInteger(seat) && seat >= 0) {
        seats.add(seat);
      }
    }
  }
  return [...seats].sort((a, b) => a - b);
}

/** TurnBanner の notice に接続通知を連結する */
export function joinNotices(...parts: (string | null | undefined)[]): string | undefined {
  const text = parts.filter((p): p is string => Boolean(p)).join(" · ");
  return text || undefined;
}

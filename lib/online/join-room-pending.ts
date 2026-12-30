import { normalizeRoomCodeInput } from "@/lib/online/room-code";

const STORAGE_KEY = "bp_pending_join";

export type PendingJoinSession = {
  roomId: string;
  playerId: string;
  seatIndex: number;
};

export type PendingJoin = {
  code: string;
  displayName: string;
  session?: PendingJoinSession;
};

export function savePendingJoin(
  code: string,
  displayName: string,
  session?: PendingJoinSession
): void {
  const payload: PendingJoin = {
    code,
    displayName: displayName.slice(0, 20),
    ...(session ? { session } : {}),
  };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // タブ内の履歴を保存できなくても参加処理を続ける。
  }
}

export function readPendingJoin(): PendingJoin | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingJoin;
    if (!parsed.code || !parsed.displayName) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingJoin(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // 保存先が使用できない場合も退出できる。
  }
}

export function pendingJoinMatchesUrlCode(
  joinCodeFromUrl: string | null
): PendingJoin | null {
  if (!joinCodeFromUrl) return null;
  const pending = readPendingJoin();
  if (!pending) return null;
  const normalized = normalizeRoomCodeInput(joinCodeFromUrl);
  const pendingCode = normalizeRoomCodeInput(pending.code);
  if (normalized.length < 6 || pendingCode !== normalized) return null;
  return pending;
}

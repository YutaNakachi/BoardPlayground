import type { JoinRoomResponse } from "./room-client";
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

// 画面遷移で同じ参加リクエストを送り直さない。秘密は永続履歴に追加しない。
let handoff: JoinRoomResponse | undefined;
export function prepareRoomHandoff(seat: JoinRoomResponse) {
  handoff = seat;
}
export function takeRoomHandoff(code: string, slug: string) {
  if (!handoff || handoff.code !== code || handoff.gameSlug !== slug) return;
  const seat = handoff;
  handoff = undefined;
  return seat;
}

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
  handoff = undefined;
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

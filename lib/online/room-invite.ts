import { normalizeRoomCodeInput } from "./room-code";
import { isOnlineSecretGame } from "./secret-games";
import { isOnlineGame } from "./types";

export function canWatchGame(slug: string): boolean {
  return isOnlineGame(slug) && !isOnlineSecretGame(slug);
}

export function roomWatchPath(gameSlug: string, code: string): string {
  return `/play/${encodeURIComponent(gameSlug)}?watch=${normalizeRoomCodeInput(code)}`;
}

/** 招待リンクのパス（開くと部屋コード入力済みで参加画面になる） */
export function roomInvitePath(gameSlug: string, code: string): string {
  return `/play/${encodeURIComponent(gameSlug)}?room=${encodeURIComponent(
    normalizeRoomCodeInput(code)
  )}`;
}

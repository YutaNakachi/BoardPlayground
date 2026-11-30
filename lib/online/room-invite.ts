import { normalizeRoomCodeInput } from "./room-code";

/** 招待リンクのパス（開くと部屋コード入力済みで参加画面になる） */
export function roomInvitePath(gameSlug: string, code: string): string {
  return `/play/${encodeURIComponent(gameSlug)}?room=${encodeURIComponent(
    normalizeRoomCodeInput(code)
  )}`;
}

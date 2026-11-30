/**
 * 「部屋に入る」モーダルはヘッダー（Header.tsx）が持つ。
 * ヘッダー以外（トップのヒーロー等）から開くときはこのイベントを送る。
 */
export const OPEN_JOIN_ROOM_EVENT = "bodopa:open-join-room";

export function requestOpenJoinRoom(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(OPEN_JOIN_ROOM_EVENT));
}

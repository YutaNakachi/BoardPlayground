import type { RoomStatus } from "./types";

export type Attention = "your-turn" | "opponent-joined" | "finished";

/** 別のタブを見ている人に知らせたい出来事。なければ null */
export function onlineAttention(room: {
  phase: "idle" | RoomStatus;
  isSpectating: boolean;
  isMyTurn: boolean;
  isHost: boolean;
  canStart: boolean;
}): Attention | null {
  if (room.isSpectating) return null;
  if (room.phase === "finished") return "finished";
  if (room.phase === "playing") return room.isMyTurn ? "your-turn" : null;
  return room.phase === "waiting" && room.isHost && room.canStart ? "opponent-joined" : null;
}

const TITLES: Record<Attention, { ja: string; en: string }> = {
  "your-turn": { ja: "あなたの番です", en: "Your turn" },
  "opponent-joined": { ja: "全員そろいました", en: "Everyone is here" },
  finished: { ja: "対局が終わりました", en: "Game over" },
};

export function attentionTitle(attention: Attention, english: boolean): string {
  return `● ${TITLES[attention][english ? "en" : "ja"]}`;
}

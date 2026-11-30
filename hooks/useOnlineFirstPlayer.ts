"use client";

import { requiredPlayerCountFromRoom } from "@/lib/online/game-options";
import {
  explicitOpeningSeat,
  openingSeatCount,
  shownOpeningSeat,
} from "@/lib/online/first-player-sync";
import { usePersistRoomOption, type RoomOptionSource } from "./useRoomOption";

/**
 * 先攻は全席ともサーバーの gameOptions を表示する。
 * ホストの選択は options 更新で部屋に書き、参加者は同じ値をポーリングと broadcast で受け取る。
 */
export function useOnlineFirstPlayer(online: RoomOptionSource) {
  const { room } = online;
  const slug = room?.gameSlug ?? "";
  const cap = room
    ? requiredPlayerCountFromRoom(slug, room.gameOptions, room.maxPlayers)
    : 2;
  const explicit = explicitOpeningSeat(room?.gameOptions);
  const seatCount = openingSeatCount(cap, explicit);
  const firstPlayer = shownOpeningSeat(room?.gameOptions, cap);
  const onFirstPlayerChange = usePersistRoomOption<number>(online, "firstPlayer");

  return { firstPlayer, onFirstPlayerChange, seatCount };
}

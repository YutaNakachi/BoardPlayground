"use client";

import { parseTicTacToeGameOptions } from "@/lib/online/game-options";
import { useRoomOption, type RoomOptionSource } from "./useRoomOption";

export function useOnlineTttMode(online: RoomOptionSource) {
  const stored = parseTicTacToeGameOptions(online.room?.gameOptions).mode;
  const { value: mode, onChange: onModeChange } =
    useRoomOption(online, "mode", stored);
  return { mode, onModeChange };
}

"use client";

import { parseDotsBoxesSize } from "@/lib/online/game-options";
import { useRoomOption, type RoomOptionSource } from "./useRoomOption";

export function useOnlineDotsBoxesSize(online: RoomOptionSource) {
  const stored = parseDotsBoxesSize(online.room?.gameOptions);
  const { value: size, onChange: onSizeChange } =
    useRoomOption(online, "size", stored);
  return { size, onSizeChange };
}

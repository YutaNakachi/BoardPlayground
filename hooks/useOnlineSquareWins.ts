"use client";

import { parseSquareWins } from "@/lib/online/game-options";
import { useRoomOption, type RoomOptionSource } from "./useRoomOption";

export function useOnlineSquareWins(online: RoomOptionSource) {
  const stored = parseSquareWins(online.room?.gameOptions);
  const { value: squareWins, onChange: onSquareWinsChange } = useRoomOption(
    online,
    "squareWins",
    stored
  );
  return { squareWins, onSquareWinsChange };
}

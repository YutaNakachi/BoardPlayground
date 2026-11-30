"use client";

import { parseHoundsSeat, type HoundsSeat } from "@/lib/online/game-options";
import { useRoomOption, type RoomOptionSource } from "./useRoomOption";

export function useOnlineHoundsSeat(online: RoomOptionSource) {
  const stored = parseHoundsSeat(online.room?.gameOptions);
  const { value: houndsSeat, onChange: onHoundsSeatChange } =
    useRoomOption<HoundsSeat>(online, "houndsSeat", stored, stored === 0 ? 1 : 0);
  return { houndsSeat, onHoundsSeatChange };
}

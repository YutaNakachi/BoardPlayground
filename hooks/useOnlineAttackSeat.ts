"use client";

import { parseAttackSeat, type AttackSeat } from "@/lib/online/game-options";
import { useRoomOption, type RoomOptionSource } from "./useRoomOption";

export function useOnlineAttackSeat(online: RoomOptionSource) {
  const stored = parseAttackSeat(online.room?.gameOptions);
  const { value: attackSeat, onChange: onAttackSeatChange } =
    useRoomOption<AttackSeat>(online, "attackSeat", stored, stored === 0 ? 1 : 0);
  return { attackSeat, onAttackSeatChange };
}
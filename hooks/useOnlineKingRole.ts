"use client";

import { parseHostStartsAsKing } from "@/lib/play/king-and-spy/game-options";
import { useRoomOption, type RoomOptionSource } from "./useRoomOption";

export function useOnlineKingRole(online: RoomOptionSource) {
  const stored = parseHostStartsAsKing(online.room?.gameOptions);
  const { value: hostStartsAsKing, onChange: onHostStartsAsKingChange } =
    useRoomOption(online, "hostStartsAsKing", stored, !stored);
  return { hostStartsAsKing, onHostStartsAsKingChange };
}

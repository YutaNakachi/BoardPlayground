"use client";

import { useCallback, useState } from "react";
import type { RoomInfo } from "@/lib/online/types";

type OnlinePhase = "idle" | "waiting" | "playing" | "finished";

export type RoomOptionSource = {
  room: RoomInfo | null;
  phase: OnlinePhase;
  isHost: boolean;
  handleUpdateGameOptions: (partial: Record<string, unknown>) => Promise<void>;
};

export function usePersistRoomOption<T>(online: RoomOptionSource, key: string) {
  const { room, phase, isHost, handleUpdateGameOptions } = online;
  const canPersist =
    isHost &&
    (phase === "waiting" ||
      phase === "finished" ||
      room?.status === "waiting" ||
      room?.status === "finished");

  return useCallback(
    (next: T) => {
      if (canPersist) void handleUpdateGameOptions({ [key]: next });
    },
    [canPersist, handleUpdateGameOptions, key]
  );
}

export function useRoomOption<T>(
  online: RoomOptionSource,
  key: string,
  stored: T,
  rematchDefault?: T
) {
  const roomId = online.room?.id;
  const [selectionByRoom, setSelectionByRoom] = useState<Record<string, T>>({});
  const persist = usePersistRoomOption<T>(online, key);
  const selection = roomId ? selectionByRoom[roomId] : undefined;
  if (online.phase === "playing" && rematchDefault !== undefined && roomId && selection !== undefined) {
    const next = { ...selectionByRoom };
    delete next[roomId];
    setSelectionByRoom(next);
  }

  const onChange = useCallback(
    (next: T) => {
      if (!roomId) return;
      setSelectionByRoom((prev) => ({ ...prev, [roomId]: next }));
      persist(next);
    },
    [roomId, persist]
  );

  // 役割は対局中の確定値に従い、再戦では専用の初期値を使う。
  const value =
    rematchDefault === undefined || online.phase === "waiting"
      ? (selection ?? stored)
      : online.phase === "finished"
        ? (selection ?? rematchDefault)
        : stored;

  return { value, onChange };
}

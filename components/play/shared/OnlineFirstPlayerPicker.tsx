"use client";

import { useEnglish } from "@/hooks/useEnglish";
import {
  PlaySetupSection,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import type { RoomPlayer } from "@/lib/online/types";

type Props = {
  players: RoomPlayer[];
  value: number;
  seatCount?: number;
  onChange?: (seat: number) => void;
  readOnly?: boolean;
};

export function OnlineFirstPlayerPicker({
  players,
  value,
  seatCount = 2,
  onChange,
  readOnly = false,
}: Props) {
  const en = useEnglish();
  const seats = Array.from({ length: seatCount }, (_, i) => i);
  const name = (seat: number) =>
    players.find((player) => player.seatIndex === seat)?.displayName || (en ? "Waiting" : "待機中");

  return (
    <PlaySetupSection label={en ? "First player" : seatCount > 2 ? "最初の手番" : "先手"}>
      {readOnly ? (
        <p className="text-center text-sm font-medium text-white">
          {name(value)}
        </p>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          {seats.map((seat) => (
            <button
              key={seat}
              type="button"
              onClick={() => onChange?.(seat)}
              className={`min-w-24 px-4 py-2 ${setupPillClass(value === seat)}`}
            >
              {name(seat)}
            </button>
          ))}
        </div>
      )}
    </PlaySetupSection>
  );
}

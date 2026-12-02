"use client";

import { setupPillClass } from "@/components/play/shared/PlaySetupCard";
import { getSeatDisplayName } from "@/lib/online/player-labels";
import type { AttackSeat } from "@/lib/online/game-options";
import type { RoomPlayer } from "@/lib/online/types";

type Props = {
  players: RoomPlayer[];
  value: AttackSeat;
  onChange?: (seat: AttackSeat) => void;
  readOnly?: boolean;
};

export function OnlineAttackSeatPicker({
  players,
  value,
  onChange,
  readOnly = false,
}: Props) {
  const defendSeat: AttackSeat = value === 0 ? 1 : 0;

  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-fg-muted">攻め側</p>
      {readOnly ? (
        <p className="text-center text-sm font-medium text-white">
          {getSeatDisplayName(players, value)}：攻め側
          <span className="mt-1 block text-xs font-normal text-fg-subtle">
            {getSeatDisplayName(players, defendSeat)}：守り側
          </span>
        </p>
      ) : (
        <>
          <div className="flex flex-wrap justify-center gap-2">
            {([0, 1] as const).map((seat) => (
              <button
                key={seat}
                type="button"
                onClick={() => onChange?.(seat)}
                className={`min-w-24 px-4 py-2 ${setupPillClass(value === seat)}`}
              >
                {getSeatDisplayName(players, seat)}
              </button>
            ))}
          </div>
          <p className="text-center text-xs text-fg-subtle">
            {getSeatDisplayName(players, value)}：攻め側 →{" "}
            {getSeatDisplayName(players, defendSeat)}：守り側
          </p>
        </>
      )}
    </div>
  );
}
"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { setupPillClass } from "@/components/play/shared/PlaySetupCard";
import type { AttackSeat } from "@/lib/online/game-options";
import type { RoomPlayer } from "@/lib/online/types";

type Props = {
  players: RoomPlayer[];
  value: AttackSeat;
  onChange?: (seat: AttackSeat) => void;
  readOnly?: boolean;
  label?: string;
};

export function OnlineAttackSeatPicker({
  players,
  value,
  onChange,
  readOnly = false,
  label = "攻め側",
}: Props) {
  const en = useEnglish();
  const defendSeat: AttackSeat = value === 0 ? 1 : 0;
  const name = (seat: AttackSeat) =>
    players.find((player) => player.seatIndex === seat)?.displayName || (en ? "Waiting" : "待機中");

  return (
    <div className="space-y-2">
      <p className="text-center text-xs text-fg-muted">{en ? englishLabel(label) : label}</p>
      {readOnly ? (
        <p className="text-center text-sm font-medium text-white">
          {name(value)}{en ? " (attack)" : "：攻め側"}
          <span className="mt-1 block text-xs font-normal text-fg-subtle">
            {name(defendSeat)}{en ? " (defend)" : "：守り側"}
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
                {name(seat)}
              </button>
            ))}
          </div>
          <p className="text-center text-xs text-fg-subtle">
            {name(value)}{en ? " (attack)" : "：攻め側"}・{name(defendSeat)}{en ? " (defend)" : "：守り側"}
          </p>
        </>
      )}
    </div>
  );
}

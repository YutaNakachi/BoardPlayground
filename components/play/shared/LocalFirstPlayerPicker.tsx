"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import {
  PlaySetupSection,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import {
  getPlayerColorName,
  getPlayerTurnStyle,
} from "@/lib/player-colors";

/** ローカル対人の先手選択。開始ボタン押下時に席番号へ確定する */
export type FirstPlayerChoice = number | "random";

export function resolveFirstPlayerChoice(
  choice: FirstPlayerChoice,
  seatCount: number
): number {
  const n = Math.max(1, seatCount);
  if (choice === "random") {
    return Math.floor(Math.random() * n);
  }
  if (!Number.isInteger(choice) || choice < 0 || choice >= n) {
    return 0;
  }
  return choice;
}

type Props = {
  value: FirstPlayerChoice;
  onChange: (value: FirstPlayerChoice) => void;
  seatCount?: number;
  seatLabels?: readonly string[];
  /**
   * 席番号 → PLAYER_TURN_STYLES の色インデックス。
   * ルドーなど席と色がずれるゲーム向け。省略時は席番号そのまま。
   */
  colorIndexForSeat?: (seat: number) => number;
};

export function LocalFirstPlayerPicker({
  value,
  onChange,
  seatCount = 2,
  seatLabels,
  colorIndexForSeat,
}: Props) {
  const en = useEnglish();
  const seats = Array.from({ length: seatCount }, (_, i) => i);

  return (
    <PlaySetupSection
      label={en ? "Who goes first?" : seatCount >= 3 ? "どの色から始める？" : "どちらから始める？"}
    >
      <div className="flex flex-wrap justify-center gap-2">
        {seats.map((seat) => {
          const colorIndex = colorIndexForSeat?.(seat) ?? seat;
          const style = getPlayerTurnStyle(colorIndex);
          const name = getPlayerColorName(colorIndex);
          const active = value === seat;
          return (
            <button
              key={seat}
              type="button"
              onClick={() => onChange(seat)}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-medium sm:px-4 ${setupPillClass(active)}`}
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot} ${style.dotShadow}`}
                aria-hidden
              />
              {seatLabels?.[seat] ?? (en ? englishLabel(name) : `${name}から`)}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onChange("random")}
          className={`min-h-11 px-3 text-sm font-medium sm:px-4 ${setupPillClass(value === "random")}`}
        >
          {en ? "Random" : "ランダム"}
        </button>
      </div>
    </PlaySetupSection>
  );
}

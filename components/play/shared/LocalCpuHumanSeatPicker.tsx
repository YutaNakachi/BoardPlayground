"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { PlaySetupSection, setupPillClass } from "@/components/play/shared/PlaySetupCard";
import type { BinaryPlayer } from "@/lib/play/cpu/types";

export type CpuSeatLabels = {
  first: string;
  second: string;
};

/** CPU 対戦での「あなたの席」。開始時に 0/1 へ確定する */
export type HumanSeatPreference = BinaryPlayer | "random";

export function resolveHumanSeatPreference(
  preference: HumanSeatPreference
): BinaryPlayer {
  if (preference === "random") {
    return Math.random() < 0.5 ? 0 : 1;
  }
  return preference;
}

const DEFAULT_LABELS: CpuSeatLabels = {
  first: "先手",
  second: "後手",
};

type Props = {
  humanSeat: HumanSeatPreference;
  onHumanSeatChange: (seat: HumanSeatPreference) => void;
  labels?: CpuSeatLabels;
};

export function LocalCpuHumanSeatPicker({
  humanSeat,
  onHumanSeatChange,
  labels = DEFAULT_LABELS,
}: Props) {
  const en = useEnglish();
  return (
    <PlaySetupSection label={en ? "Your seat" : "あなたの順番"}>
      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => onHumanSeatChange(0)}
          className={`min-h-11 px-3 text-sm font-medium sm:px-5 ${setupPillClass(humanSeat === 0)}`}
        >
          {en ? englishLabel(labels.first) : labels.first}
        </button>
        <button
          type="button"
          onClick={() => onHumanSeatChange(1)}
          className={`min-h-11 px-3 text-sm font-medium sm:px-5 ${setupPillClass(humanSeat === 1)}`}
        >
          {en ? englishLabel(labels.second) : labels.second}
        </button>
        <button
          type="button"
          onClick={() => onHumanSeatChange("random")}
          className={`min-h-11 px-3 text-sm font-medium sm:px-5 ${setupPillClass(humanSeat === "random")}`}
        >
          {en ? "Random" : "ランダム"}
        </button>
      </div>
    </PlaySetupSection>
  );
}

"use client";

import { useEnglish } from "@/hooks/useEnglish";
import { CpuDifficultyPicker } from "@/components/play/shared/CpuDifficultyPicker";
import {
  LocalCpuHumanSeatPicker,
  type CpuSeatLabels,
  type HumanSeatPreference,
} from "@/components/play/shared/LocalCpuHumanSeatPicker";
import { PlaySetupSection } from "@/components/play/shared/PlaySetupCard";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import type { CpuDifficulty } from "@/lib/play/cpu/types";

type Props = {
  kind: LocalMatchSetupKind;
  difficulty: CpuDifficulty;
  onDifficultyChange: (value: CpuDifficulty) => void;
  humanSeat: HumanSeatPreference;
  onHumanSeatChange: (seat: HumanSeatPreference) => void;
  seatLabels?: CpuSeatLabels;
};

export function LocalCpuSetupExtra({
  kind,
  difficulty,
  onDifficultyChange,
  humanSeat,
  onHumanSeatChange,
  seatLabels,
}: Props) {
  const en = useEnglish();
  if (kind !== "cpu") return null;
  return (
    <>
      <PlaySetupSection label={en ? "CPU difficulty" : "CPUの強さ"}>
        <CpuDifficultyPicker value={difficulty} onChange={onDifficultyChange} />
      </PlaySetupSection>
      <LocalCpuHumanSeatPicker
        humanSeat={humanSeat}
        onHumanSeatChange={onHumanSeatChange}
        labels={seatLabels}
      />
    </>
  );
}

"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEffect } from "react";
import { usePlayPage } from "../PlayPageContext";
import { useEnglish } from "@/hooks/useEnglish";
import { setupPillClass } from "@/components/play/shared/PlaySetupCard";
import type { CpuDifficulty } from "@/lib/play/cpu/types";

export type { CpuDifficulty };

const OPTIONS: { value: CpuDifficulty; label: string }[] = [
  { value: "easy", label: "初級" },
  { value: "normal", label: "中級" },
  { value: "hard", label: "上級" },
];

type Props = {
  value: CpuDifficulty;
  onChange: (value: CpuDifficulty) => void;
};

export function CpuDifficultyPicker({ value, onChange }: Props) {
  const { difficultyRef } = usePlayPage();
  useEffect(() => {
    if (difficultyRef) difficultyRef.current = value;
  }, [difficultyRef, value]);
  const en = useEnglish();
  return (
    <div className="flex justify-center gap-2">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={setupPillClass(value === opt.value)}
        >
          {en ? englishLabel(opt.label) : opt.label}
        </button>
      ))}
    </div>
  );
}

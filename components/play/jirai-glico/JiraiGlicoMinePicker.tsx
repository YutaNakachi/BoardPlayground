"use client";

import { MINE_MAX, MINE_MIN } from "@/lib/play/jirai-glico";

type Props = {
  selected: number[];
  maxCount: number;
  onToggle: (step: number) => void;
};

const STEPS = Array.from(
  { length: MINE_MAX - MINE_MIN + 1 },
  (_, i) => i + MINE_MIN
);

export function JiraiGlicoMinePicker({ selected, maxCount, onToggle }: Props) {
  return (
    <div
      className="rounded-2xl border border-surface-border bg-surface-raised p-2"
      role="group"
      aria-label="地雷を置く段（1〜45）"
    >
      <div className="grid grid-cols-5 gap-1.5">
        {STEPS.map((step) => {
          const active = selected.includes(step);
          const full = !active && selected.length >= maxCount;
          return (
            <button
              key={step}
              type="button"
              aria-pressed={active}
              disabled={full}
              aria-label={`${step}段目${active ? "、選択中" : ""}`}
              onClick={() => onToggle(step)}
              className={`min-h-11 min-w-11 rounded-lg border text-sm font-semibold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[color:var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-40 ${
                active
                  ? "border-accent bg-accent-strong text-white"
                  : "border-surface-border bg-surface-overlay text-fg hover:border-accent/50"
              }`}
            >
              {step}
            </button>
          );
        })}
      </div>
    </div>
  );
}

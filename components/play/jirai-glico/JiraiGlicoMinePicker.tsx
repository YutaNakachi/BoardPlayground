"use client";

import { useState } from "react";
import { useEnglish } from "@/hooks/useEnglish";
import { MINE_MAX, MINE_MIN } from "@/lib/play/jirai-glico";
import styles from "./jirai.module.css";

type Props = {
  selected: number[];
  maxCount: number;
  onToggle: (step: number) => void;
};

const PAGE_SIZE = 9;

export function JiraiGlicoMinePicker({ selected, maxCount, onToggle }: Props) {
  const en = useEnglish();
  const [page, setPage] = useState(0);
  const first = MINE_MIN + page * PAGE_SIZE;
  const last = Math.min(MINE_MAX, first + PAGE_SIZE - 1);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="btn-secondary btn-sm min-h-11 min-w-11"
          disabled={first === MINE_MIN} onClick={() => setPage(page - 1)}>{en ? "Prev" : "前へ"}</button>
        <p className="text-center text-sm tabular-nums text-fg" aria-live="polite">{en ? `Steps ${first}–${last}` : `${first}〜${last}段`}</p>
        <button type="button" className="btn-secondary btn-sm min-h-11 min-w-11"
          disabled={last === MINE_MAX} onClick={() => setPage(page + 1)}>{en ? "Next" : "次へ"}</button>
      </div>
      <div className="grid grid-cols-5 gap-1" role="group" aria-label={en ? "Steps for your traps" : "地雷を置く段"}>
        {Array.from({ length: last - first + 1 }, (_, index) => {
          const step = first + index;
          const active = selected.includes(step);
          return (
            <button key={step} type="button" aria-pressed={active}
              disabled={!active && selected.length >= maxCount} aria-label={en ? `Step ${step}` : `${step}段目`}
              onClick={() => onToggle(step)}
              className={`${styles.stoneButton} min-h-11 min-w-11 rounded-lg border text-sm font-semibold tabular-nums disabled:opacity-50 ${
                active ? "border-accent bg-accent-strong text-white" : "border-surface-border bg-surface-overlay text-fg hover:border-accent"
              }`}>
              {active && <span aria-hidden className="mr-0.5 text-amber-200">◆</span>}{step}
            </button>
          );
        })}
      </div>
    </div>
  );
}
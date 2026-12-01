"use client";

import { useEffect, useState } from "react";

/**
 * 1人用ゲームの進行表示（時間・手数・進み具合）。盤の上に常時表示する。
 * 値が変わっても幅が動かないよう tabular-nums。
 */
export type SoloStat = { label: string; value: string };

export function SoloHud({ stats, notice }: { stats: SoloStat[]; notice?: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <dl className="flex flex-wrap items-stretch justify-center gap-1.5 sm:gap-2">
        {stats.map((s) => (
          <div
            key={s.label}
            className="flex min-w-[4.5rem] flex-col items-center rounded-lg bg-surface-overlay px-3 py-1 ring-1 ring-surface-border sm:min-w-[5.5rem]"
          >
            <dt className="text-[10px] font-medium text-fg-subtle sm:text-xs">{s.label}</dt>
            <dd className="font-display text-base font-extrabold tabular-nums text-fg sm:text-lg">{s.value}</dd>
          </div>
        ))}
      </dl>
      {/* 出し入れで盤が動かないよう、空でも1行分の高さを取る */}
      <p className="min-h-5 text-center text-xs text-accent sm:text-sm" aria-live="polite">
        {notice ?? ""}
      </p>
    </div>
  );
}

/** 経過時間（秒）。running の間だけ進み、resetKey が変わると 0 に戻る */
export function useElapsedSeconds(running: boolean, resetKey: unknown): number {
  const [state, setState] = useState({ key: resetKey, seconds: 0 });
  if (state.key !== resetKey) setState({ key: resetKey, seconds: 0 });
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(
      () => setState((s) => ({ ...s, seconds: s.seconds + 1 })),
      1000
    );
    return () => window.clearInterval(id);
  }, [running, resetKey]);
  return state.key === resetKey ? state.seconds : 0;
}

export function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

"use client";

import type { WinLine } from "@/lib/play/given-four";

/** 勝利ラインのマスを強調するオーバーレイ（表示専用） */
export function GivenFourWinGlow({
  line,
  size,
}: {
  line: WinLine | null;
  size: number;
}) {
  if (!line) return null;
  const set = new Set(line.cells);
  return (
    <div
      className="pointer-events-none absolute inset-0 grid"
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      aria-hidden
    >
      {Array.from({ length: size * size }, (_, index) => (
        <div
          key={index}
          className={
            set.has(index)
              ? "rounded-lg bg-accent/20 ring-2 ring-inset ring-accent motion-safe:animate-pulse motion-reduce:animate-none"
              : ""
          }
        />
      ))}
    </div>
  );
}

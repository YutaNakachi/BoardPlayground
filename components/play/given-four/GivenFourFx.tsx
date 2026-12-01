"use client";

import { SIZE, type WinLine } from "@/lib/play/given-four";

/** 2×2 正方形勝ちか（行・列の幅がどちらも1） */
export function isSquareWinLine(cells: readonly number[]): boolean {
  if (cells.length !== 4) return false;
  const rows = cells.map((i) => Math.floor(i / SIZE));
  const cols = cells.map((i) => i % SIZE);
  return (
    Math.max(...rows) - Math.min(...rows) === 1 &&
    Math.max(...cols) - Math.min(...cols) === 1
  );
}

/**
 * 勝利ラインのマスを順に光らせるオーバーレイ。
 * 親グリッドと同じ gap / 列数で重ねる（レイアウト非干渉）。
 * key でマウントし直してアニメを発火する。
 */
export function GivenFourWinGlow({
  line,
  size,
}: {
  line: WinLine | null;
  size: number;
}) {
  if (!line) return null;

  const set = new Set(line.cells);
  const square = isSquareWinLine(line.cells);
  const minRow = Math.min(...line.cells.map((i) => Math.floor(i / size)));
  const minCol = Math.min(...line.cells.map((i) => i % size));
  const lineKey = line.cells.join("-");

  return (
    <div
      key={lineKey}
      className="pointer-events-none absolute inset-0 z-10"
      aria-hidden
    >
      <div
        className="absolute inset-0 grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: size * size }, (_, index) => {
          if (!set.has(index)) return <div key={index} />;
          const order = line.cells.indexOf(index);
          return (
            <div
              key={index}
              className="gf-win-cell relative rounded-full"
              style={{ animationDelay: `${order * 140}ms` }}
            />
          );
        })}
      </div>
      {square ? (
        <div
          className="gf-win-square absolute rounded-[1.25rem]"
          style={{
            left: `${(minCol * 100) / size}%`,
            top: `${(minRow * 100) / size}%`,
            width: `${200 / size}%`,
            height: `${200 / size}%`,
          }}
        />
      ) : null}
    </div>
  );
}

/** 置いた駒の落下クラス名（親が PieceGlyph に付ける） */
export function placeDropClass(justPlaced: boolean): string {
  return justPlaced ? "gf-place-drop" : "";
}

export const GIVEN_FOUR_FX_CSS = `
@keyframes gf-place-drop {
  0% {
    transform: translateY(-34%) scale(1.06);
    filter: drop-shadow(0 22px 8px rgba(0, 0, 0, 0.5));
  }
  72% {
    transform: translateY(3%) scale(0.97);
    filter: drop-shadow(0 4px 2px rgba(0, 0, 0, 0.35));
  }
  100% {
    transform: translateY(0) scale(1);
    filter: drop-shadow(0 3px 2px rgba(0, 0, 0, 0.28));
  }
}
@keyframes gf-hold-arrive {
  0% { transform: translateY(12px) scale(0.88); opacity: 0.4; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}
@keyframes gf-win-cell {
  0% { box-shadow: inset 0 0 0 0 rgba(255, 92, 138, 0); background: transparent; }
  35% { box-shadow: inset 0 0 0 3px rgba(255, 92, 138, 0.95), 0 0 18px rgba(255, 92, 138, 0.55); background: rgba(255, 92, 138, 0.22); }
  100% { box-shadow: inset 0 0 0 2px rgba(255, 92, 138, 0.75), 0 0 12px rgba(255, 92, 138, 0.35); background: rgba(255, 92, 138, 0.14); }
}
@keyframes gf-win-square {
  0% { opacity: 0; transform: scale(0.92); }
  40% { opacity: 1; transform: scale(1.02); }
  100% { opacity: 1; transform: scale(1); }
}
.gf-place-drop {
  animation: gf-place-drop 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gf-piece-lift {
  transform: translateY(-10px) scale(1.08);
  transition: transform 180ms ease-out;
}
.gf-hold-arrive {
  animation: gf-hold-arrive 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gf-win-cell {
  animation: gf-win-cell 700ms ease-out both;
}
.gf-win-square {
  border: 3px solid rgba(255, 92, 138, 0.95);
  box-shadow: 0 0 22px rgba(255, 92, 138, 0.55), inset 0 0 18px rgba(255, 92, 138, 0.2);
  animation: gf-win-square 560ms ease-out 120ms both;
}
@media (prefers-reduced-motion: reduce) {
  .gf-place-drop,
  .gf-hold-arrive,
  .gf-win-cell,
  .gf-win-square {
    animation: none !important;
  }
  .gf-piece-lift {
    transform: none;
    transition: none !important;
  }
}
`;

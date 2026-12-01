"use client";

import { useEffect, useState, type RefObject } from "react";
import { GF_COLS, GF_ROWS, GF_WIN, type Board } from "@/lib/play/gravity-four";
import { getPlayerTurnStyle } from "@/lib/player-colors";

/**
 * 重力四目の演出（表示専用。ゲーム状態は変更しない）。
 * - 落とした石が列を落ちて着地でつぶれて跳ねる（＋着地の光と盤の小さな揺れ）
 * - 勝ち筋の石の明滅と、端から端へ引かれる光るライン
 */

const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** 落下時間（段数が多いほど長い）。着地の揺れのタイミングにも使う */
export function gfFallMs(row: number): number {
  return Math.round(240 + row * 55);
}

/** 勝者の並び（4つ以上）を端から端までのマス番号で返す */
export function findGravityFourLine(board: Board, player: number): number[] | null {
  const at = (r: number, c: number) =>
    r >= 0 && r < GF_ROWS && c >= 0 && c < GF_COLS ? board[r * GF_COLS + c] : undefined;
  for (let row = 0; row < GF_ROWS; row++) {
    for (let col = 0; col < GF_COLS; col++) {
      if (at(row, col) !== player) continue;
      for (const [dr, dc] of DIRS) {
        if (at(row - dr, col - dc) === player) continue;
        const line: number[] = [];
        let r = row;
        let c = col;
        while (at(r, c) === player) {
          line.push(r * GF_COLS + c);
          r += dr;
          c += dc;
        }
        if (line.length >= GF_WIN) return line;
      }
    }
  }
  return null;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** 石が着地した瞬間に盤を少しだけ揺らす（transform のみ。レイアウトは動かない） */
export function useBoardJolt(
  ref: RefObject<HTMLElement | null>,
  landedIndex: number | null,
  delayMs: number
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || landedIndex === null || prefersReducedMotion()) return;
    const anim = el.animate(
      [
        { transform: "translateY(0)" },
        { transform: "translateY(2px)", offset: 0.3 },
        { transform: "translateY(-1px)", offset: 0.65 },
        { transform: "translateY(0)" },
      ],
      { duration: 220, delay: delayMs, easing: "ease-out" }
    );
    return () => anim.cancel();
  }, [ref, landedIndex, delayMs]);
}

type Seg = { x1: number; y1: number; x2: number; y2: number; w: number; h: number };

/** 勝ち筋に重ねる光るライン。マスの実位置を測って引く（盤の余白・すき間に合わせる） */
export function GravityFourWinLine({
  boardRef,
  line,
  player,
  delayMs,
}: {
  boardRef: RefObject<HTMLElement | null>;
  line: readonly number[];
  player: number;
  /** 最後の石が着地してから引き始める */
  delayMs: number;
}) {
  const [seg, setSeg] = useState<Seg | null>(null);
  const first = line[0]!;
  const last = line[line.length - 1]!;

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const a = board.querySelector<HTMLElement>(`[data-cell="${first}"]`);
      const b = board.querySelector<HTMLElement>(`[data-cell="${last}"]`);
      if (!a || !b) return;
      const base = board.getBoundingClientRect();
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      setSeg({
        x1: ra.left + ra.width / 2 - base.left,
        y1: ra.top + ra.height / 2 - base.top,
        x2: rb.left + rb.width / 2 - base.left,
        y2: rb.top + rb.height / 2 - base.top,
        w: base.width,
        h: base.height,
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, [boardRef, first, last]);

  if (!seg) return null;
  const color = getPlayerTurnStyle(player).fill;
  return (
    <svg
      className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
      viewBox={`0 0 ${seg.w} ${seg.h}`}
      aria-hidden
    >
      <line
        className="gf-line gf-line-glow"
        x1={seg.x1}
        y1={seg.y1}
        x2={seg.x2}
        y2={seg.y2}
        pathLength={1}
        stroke={color}
        strokeWidth={14}
        strokeLinecap="round"
        style={{
          filter: "blur(3px)",
          animationDelay: `${delayMs}ms, ${delayMs + 500}ms`,
        }}
      />
      <line
        className="gf-line"
        x1={seg.x1}
        y1={seg.y1}
        x2={seg.x2}
        y2={seg.y2}
        pathLength={1}
        stroke="#ffffff"
        strokeWidth={4}
        strokeLinecap="round"
        style={{ animationDelay: `${delayMs}ms` }}
      />
    </svg>
  );
}

export const GRAVITY_FOUR_FX_CSS = `
  @keyframes gf-fall {
    0% { transform: translateY(calc(var(--drop-rows, 1) * -125%)); opacity: 0; animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45); }
    12% { opacity: 1; }
    68% { transform: translateY(0) scale(1, 1); animation-timing-function: ease-out; }
    78% { transform: translateY(7%) scale(1.14, 0.82); animation-timing-function: ease-out; }
    89% { transform: translateY(-9%) scale(0.95, 1.06); animation-timing-function: ease-in; }
    100% { transform: translateY(0) scale(1, 1); opacity: 1; }
  }
  @keyframes gf-impact {
    0% { transform: scale(0.7); opacity: 0; }
    15% { opacity: 0.85; }
    100% { transform: scale(1.7); opacity: 0; }
  }
  @keyframes gf-ghost {
    0%, 100% { opacity: 0.28; transform: scale(0.94); }
    50% { opacity: 0.55; transform: scale(1); }
  }
  @keyframes gf-win {
    0%, 100% { opacity: 0.55; box-shadow: 0 0 6px 1px rgba(255,255,255,0.35), inset 0 0 6px rgba(255,255,255,0.3); transform: scale(1); }
    50% { opacity: 1; box-shadow: 0 0 18px 5px rgba(255,255,255,0.6), inset 0 0 10px rgba(255,255,255,0.55); transform: scale(1.1); }
  }
  @keyframes gf-draw {
    from { stroke-dashoffset: 1; }
    to { stroke-dashoffset: 0; }
  }
  @keyframes gf-glow {
    0%, 100% { opacity: 0.45; }
    50% { opacity: 0.9; }
  }
  .gf-fall { animation-name: gf-fall; animation-fill-mode: both; }
  .gf-impact { animation: gf-impact 420ms ease-out both; }
  .gf-ghost { animation: gf-ghost 1.1s ease-in-out infinite; }
  .gf-win { animation: gf-win 1.2s ease-in-out infinite both; }
  .gf-line { stroke-dasharray: 1; animation: gf-draw 480ms cubic-bezier(0.6, 0, 0.3, 1) both; }
  .gf-line-glow { opacity: 0.6; animation: gf-draw 480ms cubic-bezier(0.6, 0, 0.3, 1) both, gf-glow 1.6s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) {
    .gf-fall, .gf-ghost, .gf-win, .gf-line, .gf-line-glow { animation: none; }
    .gf-ghost { opacity: 0.4; }
    .gf-win { opacity: 1; box-shadow: 0 0 14px 4px rgba(255,255,255,0.55); }
    .gf-impact { animation: none; opacity: 0; }
  }
`;

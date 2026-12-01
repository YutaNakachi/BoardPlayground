"use client";

import { useEffect, useState, type RefObject } from "react";
import { TTT_SIZE, type Board } from "@/lib/play/tic-tac-toe";

/**
 * 三目並べの演出（表示専用。ゲーム状態は変更しない）。
 * - ×／○ を SVG の線で「書く」（stroke-dashoffset）
 * - ローテモードで消えた印は、薄くなりながら縮んで消える
 * - 勝ち筋に線を引く
 */

/** × と ○ の SVG。draw のときは線を書くアニメーション */
export function TttMark({
  player,
  draw = false,
  className = "",
}: {
  player: number;
  draw?: boolean;
  className?: string;
}) {
  const anim = draw ? "ttt-draw" : "";
  return (
    <svg
      viewBox="0 0 100 100"
      className={`h-[62%] w-[62%] overflow-visible ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={11}
      strokeLinecap="round"
      aria-hidden
    >
      {player === 0 ? (
        <>
          <line className={anim} x1={18} y1={18} x2={82} y2={82} pathLength={1} />
          <line
            className={anim}
            x1={82}
            y1={18}
            x2={18}
            y2={82}
            pathLength={1}
            style={draw ? { animationDelay: "150ms" } : undefined}
          />
        </>
      ) : (
        <circle
          className={anim}
          cx={50}
          cy={50}
          r={34}
          pathLength={1}
          transform="rotate(-90 50 50)"
        />
      )}
    </svg>
  );
}

export type TttVanish = { seq: number; index: number; player: number } | null;

/** 盤面差分から「ローテモードで消えた印」を求める（リセットでは出さない） */
export function useTttVanish(board: Board): TttVanish {
  const [prev, setPrev] = useState<Board>(board);
  const [vanish, setVanish] = useState<TttVanish>(null);
  const [seq, setSeq] = useState(0);

  const changed =
    prev !== board &&
    (prev.length !== board.length || board.some((cell, i) => cell !== prev[i]));
  if (changed) {
    let placed = 0;
    const removed: number[] = [];
    if (prev.length === board.length) {
      for (let i = 0; i < board.length; i++) {
        if (prev[i] === null && board[i] !== null) placed++;
        else if (prev[i] !== null && board[i] === null) removed.push(i);
      }
    }
    setPrev(board);
    setSeq(seq + 1);
    if (placed === 1 && removed.length === 1) {
      const index = removed[0]!;
      setVanish({ seq: seq + 1, index, player: prev[index]! });
    } else {
      setVanish(null);
    }
  }
  return vanish;
}

/** 勝者の3つ並びのマス番号 */
export function findTttLine(board: Board, player: number): number[] | null {
  const lines: number[][] = [];
  for (let i = 0; i < TTT_SIZE; i++) {
    lines.push([0, 1, 2].map((k) => i * TTT_SIZE + k));
    lines.push([0, 1, 2].map((k) => k * TTT_SIZE + i));
  }
  lines.push([0, 4, 8], [2, 4, 6]);
  return lines.find((line) => line.every((i) => board[i] === player)) ?? null;
}

type Seg = { x1: number; y1: number; x2: number; y2: number; w: number; h: number };

/** 勝ち筋の線。マスの実位置を測って、端のマスの少し外まで引く */
export function TttWinLine({
  gridRef,
  line,
  color,
}: {
  gridRef: RefObject<HTMLElement | null>;
  line: readonly number[];
  color: string;
}) {
  const [seg, setSeg] = useState<Seg | null>(null);
  const first = line[0]!;
  const last = line[line.length - 1]!;

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const a = grid.querySelector<HTMLElement>(`[data-cell="${first}"]`);
      const b = grid.querySelector<HTMLElement>(`[data-cell="${last}"]`);
      if (!a || !b) return;
      const base = grid.getBoundingClientRect();
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const ax = ra.left + ra.width / 2 - base.left;
      const ay = ra.top + ra.height / 2 - base.top;
      const bx = rb.left + rb.width / 2 - base.left;
      const by = rb.top + rb.height / 2 - base.top;
      // 端のマスの中心から 30% ほど外へ伸ばす
      const ext = 0.3 * ra.width;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const ux = ((bx - ax) / len) * ext;
      const uy = ((by - ay) / len) * ext;
      setSeg({
        x1: ax - ux,
        y1: ay - uy,
        x2: bx + ux,
        y2: by + uy,
        w: base.width,
        h: base.height,
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [gridRef, first, last]);

  if (!seg) return null;
  return (
    <svg
      className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
      viewBox={`0 0 ${seg.w} ${seg.h}`}
      aria-hidden
    >
      <line
        className="ttt-line ttt-line-glow"
        x1={seg.x1}
        y1={seg.y1}
        x2={seg.x2}
        y2={seg.y2}
        pathLength={1}
        stroke={color}
        strokeWidth={16}
        strokeLinecap="round"
        style={{ filter: "blur(4px)" }}
      />
      <line
        className="ttt-line"
        x1={seg.x1}
        y1={seg.y1}
        x2={seg.x2}
        y2={seg.y2}
        pathLength={1}
        stroke="#ffffff"
        strokeWidth={6}
        strokeLinecap="round"
      />
    </svg>
  );
}

export const TTT_FX_CSS = `
  @keyframes ttt-draw-kf {
    from { stroke-dashoffset: 1; }
    to { stroke-dashoffset: 0; }
  }
  @keyframes ttt-vanish {
    0% { opacity: 0.55; transform: scale(1) rotate(0deg); filter: blur(0); }
    100% { opacity: 0; transform: scale(0.55) rotate(-12deg); filter: blur(4px); }
  }
  @keyframes ttt-fading {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 0.2; }
  }
  @keyframes ttt-glow {
    0%, 100% { opacity: 0.45; }
    50% { opacity: 0.9; }
  }
  @keyframes ttt-win-cell {
    0% { transform: scale(1); }
    40% { transform: scale(1.14); }
    100% { transform: scale(1.04); }
  }
  .ttt-draw { stroke-dasharray: 1; animation: ttt-draw-kf 260ms cubic-bezier(0.5, 0, 0.3, 1) both; }
  .ttt-vanish { animation: ttt-vanish 520ms ease-in both; }
  .ttt-fading { animation: ttt-fading 1.6s ease-in-out infinite; }
  .ttt-line { stroke-dasharray: 1; animation: ttt-draw-kf 420ms 280ms cubic-bezier(0.6, 0, 0.3, 1) both; }
  .ttt-line-glow { opacity: 0.6; animation: ttt-draw-kf 420ms 280ms cubic-bezier(0.6, 0, 0.3, 1) both, ttt-glow 1.6s 800ms ease-in-out infinite; }
  .ttt-win-cell { animation: ttt-win-cell 380ms ease-out both; }
  @media (prefers-reduced-motion: reduce) {
    .ttt-draw, .ttt-line, .ttt-line-glow, .ttt-win-cell { animation: none; }
    .ttt-fading { animation: none; opacity: 0.35; }
    .ttt-vanish { animation: none; opacity: 0; }
  }
`;

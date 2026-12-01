"use client";

import { GOMOKU_SIZE, type Board } from "@/lib/play/gomoku";
import { getPlayerTurnStyle } from "@/lib/player-colors";

/**
 * 五目並べの演出（表示専用。ゲーム状態は変更しない）。
 * - 置いた石のまわりに広がる「トン」という波紋
 * - 勝ったときの5つ並びに光るラインを引き、石を順に光らせる
 */

const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** 勝者の並び（5つ以上）を端から端までのマス番号で返す。見つからなければ null */
export function findGomokuLine(board: Board, player: number): number[] | null {
  const at = (r: number, c: number) =>
    r >= 0 && r < GOMOKU_SIZE && c >= 0 && c < GOMOKU_SIZE
      ? board[r * GOMOKU_SIZE + c]
      : undefined;
  for (let row = 0; row < GOMOKU_SIZE; row++) {
    for (let col = 0; col < GOMOKU_SIZE; col++) {
      if (at(row, col) !== player) continue;
      for (const [dr, dc] of DIRS) {
        if (at(row - dr, col - dc) === player) continue;
        const line: number[] = [];
        let r = row;
        let c = col;
        while (at(r, c) === player) {
          line.push(r * GOMOKU_SIZE + c);
          r += dr;
          c += dc;
        }
        if (line.length >= 5) return line;
      }
    }
  }
  return null;
}

/** 勝ち筋のライン（盤のグリッドに重ねる絶対配置の SVG） */
export function GomokuWinLine({
  line,
  player,
}: {
  line: readonly number[];
  player: number;
}) {
  const first = line[0]!;
  const last = line[line.length - 1]!;
  const x1 = (first % GOMOKU_SIZE) + 0.5;
  const y1 = Math.floor(first / GOMOKU_SIZE) + 0.5;
  const x2 = (last % GOMOKU_SIZE) + 0.5;
  const y2 = Math.floor(last / GOMOKU_SIZE) + 0.5;
  const color = getPlayerTurnStyle(player).fill;
  return (
    <svg
      className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
      viewBox={`0 0 ${GOMOKU_SIZE} ${GOMOKU_SIZE}`}
      aria-hidden
    >
      {/* 外側のにじみ */}
      <line
        className="gm-line gm-line-glow"
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        pathLength={1}
        stroke={color}
        strokeWidth={0.55}
        strokeLinecap="round"
        opacity={0.45}
        style={{ filter: "blur(0.18px)" }}
      />
      <line
        className="gm-line"
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        pathLength={1}
        stroke="#fff7ed"
        strokeWidth={0.16}
        strokeLinecap="round"
      />
    </svg>
  );
}

export const GOMOKU_FX_CSS = `
  @keyframes gm-tap {
    0% { transform: scale(0.55); opacity: 0.7; }
    100% { transform: scale(2.6); opacity: 0; }
  }
  @keyframes gm-land {
    0% { transform: scale(1.35); opacity: 0; box-shadow: 0 10px 14px rgba(0,0,0,0.0); }
    55% { transform: scale(0.94); opacity: 1; }
    80% { transform: scale(1.03); }
    100% { transform: scale(1); opacity: 1; }
  }
  @keyframes gm-draw {
    from { stroke-dashoffset: 1; }
    to { stroke-dashoffset: 0; }
  }
  @keyframes gm-glow {
    0%, 100% { opacity: 0.35; }
    50% { opacity: 0.75; }
  }
  @keyframes gm-win-stone {
    0% { transform: scale(1); filter: brightness(1); }
    40% { transform: scale(1.18); filter: brightness(1.35); }
    100% { transform: scale(1.06); filter: brightness(1.12); }
  }
  .gm-tap { animation: gm-tap 620ms cubic-bezier(0.2, 0.7, 0.3, 1) both; }
  .gm-tap-2 { animation: gm-tap 760ms 110ms cubic-bezier(0.2, 0.7, 0.3, 1) both; }
  .gm-land { animation: gm-land 300ms cubic-bezier(0.3, 0.7, 0.4, 1) both; }
  .gm-line { stroke-dasharray: 1; animation: gm-draw 520ms 320ms cubic-bezier(0.6, 0, 0.3, 1) both; }
  .gm-line-glow { animation: gm-draw 520ms 320ms cubic-bezier(0.6, 0, 0.3, 1) both, gm-glow 1.8s 900ms ease-in-out infinite; }
  .gm-win-stone { animation: gm-win-stone 420ms ease-out both; }
  @media (prefers-reduced-motion: reduce) {
    .gm-land, .gm-win-stone, .gm-line, .gm-line-glow { animation: none; }
    .gm-tap, .gm-tap-2 { animation: none; opacity: 0; }
  }
`;

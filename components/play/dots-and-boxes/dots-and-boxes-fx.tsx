"use client";

import { useState, type CSSProperties } from "react";

/**
 * ドット・アンド・ボックスの演出（表示専用。ゲーム状態は変更しない）。
 * - 引いた線が点から点へ伸びる
 * - 完成した箱に色が広がり、小さな光が散る。1手で2箱取ったら順に
 * - 同じプレイヤーが続けて箱を取ると「n箱連続」を TurnBanner に出す
 */

/** 線が伸びきるまで（箱の演出はこのあと） */
export const DB_LINE_MS = 220;
/** 1手で複数の箱を取ったときの箱ごとの遅れ */
export const DB_BOX_STEP_MS = 140;

export type DbBoxFx = {
  seq: number;
  /** 新しく取られた箱 → 演出開始の遅れ（ms） */
  boxes: ReadonlyMap<number, number>;
  /** 同じプレイヤーが続けて取った箱の数（ターンが変わったら 0） */
  streak: number;
  streakPlayer: number | null;
};

const EMPTY: DbBoxFx = { seq: 0, boxes: new Map(), streak: 0, streakPlayer: null };

/** 箱の持ち主の差分から、新しく取られた箱と連続取得数を求める */
export function useDbBoxFx(
  owners: readonly (number | null)[],
  drawnCount: number
): DbBoxFx {
  const [prev, setPrev] = useState({ owners, drawnCount });
  const [fx, setFx] = useState<DbBoxFx>(EMPTY);

  const changed =
    prev.drawnCount !== drawnCount ||
    prev.owners.length !== owners.length ||
    owners.some((owner, i) => owner !== prev.owners[i]);

  if (changed) {
    const fresh: number[] = [];
    let reset = prev.owners.length !== owners.length || drawnCount < prev.drawnCount;
    if (!reset) {
      for (let i = 0; i < owners.length; i++) {
        const before = prev.owners[i];
        const after = owners[i];
        if (before === null && after !== null) fresh.push(i);
        else if (before !== null && after !== before) reset = true;
      }
    }
    setPrev({ owners, drawnCount });
    if (reset) {
      setFx({ ...EMPTY, seq: fx.seq + 1 });
    } else if (fresh.length > 0) {
      const player = owners[fresh[0]!]!;
      const boxes = new Map<number, number>();
      fresh.forEach((box, i) => boxes.set(box, DB_LINE_MS + i * DB_BOX_STEP_MS));
      const streak =
        (fx.streakPlayer === player ? fx.streak : 0) + fresh.length;
      setFx({ seq: fx.seq + 1, boxes, streak, streakPlayer: player });
    } else {
      // 箱を取らずに線を引いた → 連続は途切れる
      setFx({ seq: fx.seq + 1, boxes: new Map(), streak: 0, streakPlayer: null });
    }
  }
  return fx;
}

const SPARKS: [number, number][] = [
  [0, -1],
  [0.87, -0.5],
  [0.87, 0.5],
  [0, 1],
  [-0.87, 0.5],
  [-0.87, -0.5],
];

/** 箱の中心から散る小さな光 */
export function DbSparkles({
  cx,
  cy,
  reach,
  color,
  delayMs,
}: {
  cx: number;
  cy: number;
  reach: number;
  color: string;
  delayMs: number;
}) {
  return (
    <g className="pointer-events-none" aria-hidden>
      {SPARKS.map(([dx, dy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={i % 2 === 0 ? 1.1 : 0.8}
          fill={i % 2 === 0 ? "#ffffff" : color}
          className="db-spark"
          style={
            {
              "--db-dx": `${dx * reach}px`,
              "--db-dy": `${dy * reach}px`,
              animationDelay: `${delayMs + (i % 2) * 40}ms`,
            } as CSSProperties
          }
        />
      ))}
    </g>
  );
}

export const DB_FX_CSS = `
  @keyframes db-draw {
    from { stroke-dashoffset: 1; }
    to { stroke-dashoffset: 0; }
  }
  @keyframes db-fill {
    from { opacity: 0; }
    to { opacity: 0.18; }
  }
  @keyframes db-wash {
    0% { opacity: 0; transform: scale(0.35); }
    35% { opacity: 0.7; transform: scale(1); }
    100% { opacity: 0; transform: scale(1); }
  }
  @keyframes db-num {
    0% { opacity: 0; transform: scale(0.3); }
    60% { opacity: 1; transform: scale(1.35); }
    100% { opacity: 1; transform: scale(1); }
  }
  @keyframes db-spark {
    0% { opacity: 0; transform: translate(0, 0) scale(0.4); }
    20% { opacity: 1; }
    100% { opacity: 0; transform: translate(var(--db-dx), var(--db-dy)) scale(1); }
  }
  .db-box { transform-box: fill-box; transform-origin: center; }
  .db-draw { stroke-dasharray: 1; animation: db-draw ${DB_LINE_MS}ms cubic-bezier(0.4, 0, 0.2, 1) both; }
  .db-fill { animation: db-fill 260ms ease-out both; }
  .db-wash { animation: db-wash 620ms ease-out both; }
  .db-num { animation: db-num 360ms cubic-bezier(0.3, 0.7, 0.4, 1) both; }
  .db-spark { animation: db-spark 560ms ease-out both; }
  @media (prefers-reduced-motion: reduce) {
    .db-draw, .db-num { animation: none; }
    .db-fill { animation: none; opacity: 0.18; }
    .db-wash, .db-spark { animation: none; opacity: 0; }
  }
`;

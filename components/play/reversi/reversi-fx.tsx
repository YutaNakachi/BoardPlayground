"use client";

import { useEnglish } from "@/hooks/useEnglish";

import { useEffect, useState } from "react";
import type { Board } from "@/lib/play/reversi";
import { playerPieceClasses } from "@/lib/player-colors";

/**
 * リバーシの演出（表示専用。ゲーム状態は変更しない）。
 *
 * 盤面の前回描画との差分から「置いた石」と「裏返った石」を求め、
 * 裏返しは置いた石からの距離に応じて順に波紋のように広げる。
 * ローカル・CPU・オンライン相手の手のどれでも、盤面が変わればここで拾える。
 */

const SIZE = 8;
/** 置いた石が着地するまで（rv-drop の着地点）の待ち */
const FLIP_START_MS = 150;
/** 距離 1 マスごとの裏返しの遅れ */
const FLIP_STEP_MS = 85;

export type ReversiFx = {
  /** 演出の世代。キーに混ぜてアニメーションを毎回やり直す */
  seq: number;
  placed: number | null;
  /** 裏返った石 → アニメーション開始の遅れ（ms） */
  flips: ReadonlyMap<number, number>;
};

const EMPTY_FX: ReversiFx = { seq: 0, placed: null, flips: new Map() };

export function useReversiFx(board: Board): ReversiFx {
  const [prev, setPrev] = useState<Board>(board);
  const [fx, setFx] = useState<ReversiFx>(EMPTY_FX);

  const changed =
    prev !== board &&
    (prev.length !== board.length || board.some((cell, i) => cell !== prev[i]));

  if (changed) {
    const placedList: number[] = [];
    const flipped: number[] = [];
    let emptied = 0;
    if (prev.length === board.length) {
      for (let i = 0; i < board.length; i++) {
        const before = prev[i];
        const after = board[i];
        if (before === null && after !== null) placedList.push(i);
        else if (before !== null && after === null) emptied++;
        else if (before !== after) flipped.push(i);
      }
    }
    setPrev(board);
    // 1手ぶんの変化（1つ置いて、空いたマスがない）だけ演出する。リセット・部屋切り替えは静かに。
    if (placedList.length === 1 && emptied === 0) {
      const placed = placedList[0]!;
      const pr = Math.floor(placed / SIZE);
      const pc = placed % SIZE;
      const flips = new Map<number, number>();
      for (const i of flipped) {
        const d = Math.max(
          Math.abs(Math.floor(i / SIZE) - pr),
          Math.abs((i % SIZE) - pc)
        );
        flips.set(i, FLIP_START_MS + (d - 1) * FLIP_STEP_MS);
      }
      setFx({ seq: fx.seq + 1, placed, flips });
    } else {
      setFx({ seq: fx.seq + 1, placed: null, flips: new Map() });
    }
  }

  return fx;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** 0 から target まで数え上げる（reduced motion では即座に target） */
function useCountUp(target: number, durationMs: number, delayMs: number): number {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const start = performance.now() + delayMs;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / durationMs));
      // 最後にゆっくり止まる
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, delayMs, reduced]);
  return reduced ? target : value;
}

/** 終局時の石数カウントアップ（ResultPanel の details に入れる） */
export function ReversiScoreCountUp({
  counts,
  labels,
}: {
  counts: readonly number[];
  labels: readonly [string, string];
}) {
  const en = useEnglish();
  const a = counts[0] ?? 0;
  const b = counts[1] ?? 0;
  const shownA = useCountUp(a, 1100, 250);
  const shownB = useCountUp(b, 1100, 250);
  const total = Math.max(1, a + b);
  const done = shownA === a && shownB === b;
  const winner = a === b ? null : a > b ? 0 : 1;

  return (
    <div
      className="mx-auto mt-1 w-full max-w-xs"
      role="img"
      aria-label={en ? `${labels[0]} ${a}, ${labels[1]} ${b}` : `${labels[0]} ${a}個、${labels[1]} ${b}個`}
    >
      <div className="flex items-center justify-between gap-3">
        {[0, 1].map((seat) => {
          const shown = seat === 0 ? shownA : shownB;
          const win = done && winner === seat;
          return (
            <div
              key={seat}
              className={`flex items-center gap-2 ${seat === 1 ? "flex-row-reverse" : ""}`}
            >
              <span
                className={`block h-6 w-6 rounded-full ${playerPieceClasses(seat)}`}
                aria-hidden
              />
              <span
                className={`font-display text-2xl font-extrabold tabular-nums transition-transform duration-300 motion-reduce:transition-none ${
                  win ? "scale-125 text-white" : "text-fg"
                }`}
              >
                {shown}
              </span>
            </div>
          );
        })}
      </div>
      {/* 石数の割合バー（左右から伸びる） */}
      <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-surface-overlay">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent"
          style={{ width: `${(shownA / total) * 100}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 rounded-full bg-sky-400"
          style={{ width: `${(shownB / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

/** 置いた石・裏返し・パス通知の keyframes（このゲームだけで使う） */
export const REVERSI_FX_CSS = `
  @keyframes rv-drop {
    0% { transform: translateY(-38%) scale(1.5); opacity: 0; }
    45% { opacity: 1; }
    58% { transform: translateY(0) scale(0.88); }
    78% { transform: translateY(0) scale(1.07); }
    100% { transform: translateY(0) scale(1); opacity: 1; }
  }
  @keyframes rv-shadow {
    0% { transform: scale(0.4); opacity: 0; }
    58% { transform: scale(1); opacity: 0.55; }
    100% { transform: scale(1); opacity: 0; }
  }
  @keyframes rv-ripple {
    0% { transform: scale(0.85); opacity: 0.75; }
    100% { transform: scale(1.9); opacity: 0; }
  }
  @keyframes rv-flip {
    0% { transform: rotateY(0deg) scale(1); }
    49.9% { transform: rotateY(90deg) scale(1.16); }
    50.1% { transform: rotateY(-90deg) scale(1.16); }
    100% { transform: rotateY(0deg) scale(1); }
  }
  @keyframes rv-old-face {
    0%, 49.9% { opacity: 1; }
    50%, 100% { opacity: 0; }
  }
  @keyframes rv-flip-glint {
    0%, 45% { opacity: 0; }
    60% { opacity: 0.7; }
    100% { opacity: 0; }
  }
  @keyframes rv-pass-pulse {
    0% { opacity: 0; box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.0), inset 0 0 0 2px rgba(251, 191, 36, 0.9); }
    20% { opacity: 1; }
    45% { box-shadow: 0 0 22px 4px rgba(251, 191, 36, 0.35), inset 0 0 0 2px rgba(251, 191, 36, 0.9); }
    70% { opacity: 1; box-shadow: 0 0 6px 0 rgba(251, 191, 36, 0.2), inset 0 0 0 2px rgba(251, 191, 36, 0.7); }
    100% { opacity: 0; box-shadow: 0 0 0 0 rgba(251, 191, 36, 0), inset 0 0 0 2px rgba(251, 191, 36, 0); }
  }
  .rv-drop { animation: rv-drop 300ms cubic-bezier(0.3, 0.7, 0.4, 1) both; }
  .rv-shadow { animation: rv-shadow 300ms ease-out both; }
  .rv-ripple { animation: rv-ripple 520ms 150ms cubic-bezier(0.2, 0.7, 0.3, 1) both; }
  .rv-flip { animation: rv-flip 380ms cubic-bezier(0.45, 0, 0.35, 1) both; }
  .rv-old-face { animation: rv-old-face 380ms linear both; }
  .rv-flip-glint { animation: rv-flip-glint 380ms ease-out both; }
  .rv-pass-pulse { animation: rv-pass-pulse 1400ms ease-out both; }
  @media (prefers-reduced-motion: reduce) {
    .rv-drop, .rv-flip, .rv-pass-pulse { animation: none; }
    .rv-shadow, .rv-ripple, .rv-old-face, .rv-flip-glint { animation: none; opacity: 0; }
  }
`;

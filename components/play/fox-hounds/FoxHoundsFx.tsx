"use client";

import { useEffect, useState } from "react";
import {
  FH_NEIGHBORS,
  FH_NODE_POS,
  type FoxHoundsWinReason,
  type Player,
} from "@/lib/play/fox-hounds";

/**
 * ウサギと猟犬の演出（表示専用。ゲーム状態は変えない）。
 * 前回の盤と今の盤を比べて「どの駒がどこへ動いたか」を求め、盤の SVG の中で動かす。
 * CPU・オンラインの相手の手でも同じ演出になる。
 */

const SLIDE_MS = 320;

type Cell = Player | null;

type SlideFx = { id: number; player: Player; from: number; to: number };

export type FoxHoundsFinale = {
  id: number;
  reason: FoxHoundsWinReason;
  hare: number;
  /** ウサギを囲んだ猟犬（ウサギの隣にいる猟犬） */
  hounds: number[];
};

function diffBoards(prev: readonly Cell[], next: readonly Cell[]): Omit<SlideFx, "id"> | null {
  if (prev.length !== next.length) return null;
  let from = -1;
  let to = -1;
  for (let i = 0; i < next.length; i++) {
    if (prev[i] === next[i]) continue;
    if (prev[i] !== null && next[i] === null && from < 0) from = i;
    else if (prev[i] === null && next[i] !== null && to < 0) to = i;
    else return null;
  }
  if (from < 0 || to < 0 || prev[from] !== next[to]) return null;
  return { player: next[to]!, from, to };
}

function usePrefersReducedMotion(): boolean {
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

export function useFoxHoundsFx(
  board: readonly Cell[],
  reason: FoxHoundsWinReason | null
) {
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const [prevReason, setPrevReason] = useState(reason);
  const [fx, setFx] = useState<SlideFx | null>(null);
  const [finale, setFinale] = useState<FoxHoundsFinale | null>(null);

  if (prevBoard !== board) {
    setPrevBoard(board);
    const next = reduced ? null : diffBoards(prevBoard, board);
    if (next) {
      setFx({ ...next, id: (fx?.id ?? 0) + 1 });
    } else if (prevBoard.some((p, i) => p !== board[i])) {
      setFx(null);
    }
  }
  if (prevReason !== reason) {
    setPrevReason(reason);
    const hare = board.indexOf(1);
    if (reason && !reduced && hare >= 0) {
      setFinale({
        id: (finale?.id ?? 0) + 1,
        reason,
        hare,
        hounds: (FH_NEIGHBORS[hare] ?? []).filter((n) => board[n] === 0),
      });
    } else {
      setFinale(null);
    }
  }

  const fxId = fx?.id;
  useEffect(() => {
    if (fxId == null) return;
    const t = window.setTimeout(
      () => setFx((cur) => (cur?.id === fxId ? null : cur)),
      SLIDE_MS + 480
    );
    return () => window.clearTimeout(t);
  }, [fxId]);

  return { fx, finale };
}

export function isFoxHoundsFxTarget(fx: SlideFx | null, index: number) {
  return fx?.to === index;
}

function GhostPiece({ player }: { player: Player }) {
  return (
    <>
      <circle
        r={6}
        fill={player === 1 ? "url(#fh-hare)" : "url(#fh-hound)"}
        stroke="#94a3b8"
        strokeWidth={1.2}
      />
      {player === 1 ? (
        <text textAnchor="middle" dominantBaseline="central" fontSize="9" className="select-none">
          🐇
        </text>
      ) : (
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="8.5"
          transform="scale(-1, 1)"
          className="select-none"
        >
          🐕
        </text>
      )}
    </>
  );
}

/** 盤の SVG の中、点・駒の手前に置く。座標は盤の viewBox と同じ */
export function FoxHoundsFxLayer({ fx }: { fx: SlideFx | null }) {
  return (
    <g className="fh-fx pointer-events-none" aria-hidden>
      <style>{FOX_HOUNDS_FX_CSS}</style>
      {fx ? (
        <>
          {/* 足あと: 元の点から着地点へ光の筋 */}
          <line
            key={`trail-${fx.id}`}
            x1={FH_NODE_POS[fx.from]!.x}
            y1={FH_NODE_POS[fx.from]!.y}
            x2={FH_NODE_POS[fx.to]!.x}
            y2={FH_NODE_POS[fx.to]!.y}
            stroke={fx.player === 1 ? "#e2e8f0" : "#fbbf24"}
            strokeWidth={3}
            strokeLinecap="round"
            className="fh-trail"
          />
          <g transform={`translate(${FH_NODE_POS[fx.to]!.x} ${FH_NODE_POS[fx.to]!.y})`}>
            <circle r={6} fill="none" stroke="#fde68a" strokeWidth={1.2} className="fh-ripple" style={{ animationDelay: `${SLIDE_MS - 30}ms` }} />
          </g>
          <g transform={`translate(${FH_NODE_POS[fx.to]!.x} ${FH_NODE_POS[fx.to]!.y})`}>
            <g
              key={`slide-${fx.id}`}
              className="fh-slide"
              style={
                {
                  "--dx": `${FH_NODE_POS[fx.from]!.x - FH_NODE_POS[fx.to]!.x}px`,
                  "--dy": `${FH_NODE_POS[fx.from]!.y - FH_NODE_POS[fx.to]!.y}px`,
                } as React.CSSProperties
              }
            >
              <g className={fx.player === 1 ? "fh-hop" : "fh-lift"}>
                <GhostPiece player={fx.player} />
              </g>
            </g>
          </g>
        </>
      ) : null}
    </g>
  );
}

/** 決着の演出。駒より手前に描く */
export function FoxHoundsFinaleLayer({ finale }: { finale: FoxHoundsFinale | null }) {
  if (!finale) return null;
  const hare = FH_NODE_POS[finale.hare]!;
  const trapped = finale.reason === "hare-trapped";
  const delay = SLIDE_MS + 60;
  return (
    <g key={`fin-${finale.id}`} className="fh-fx pointer-events-none" aria-hidden>
      {trapped ? (
        <>
          {/* 包囲: 猟犬からウサギへ赤い線が伸び、輪が締まる */}
          {finale.hounds.map((h, i) => {
            const p = FH_NODE_POS[h]!;
            const len = Math.hypot(p.x - hare.x, p.y - hare.y);
            return (
              <g key={h}>
                <line
                  x1={p.x}
                  y1={p.y}
                  x2={hare.x}
                  y2={hare.y}
                  stroke="#f87171"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  className="fh-net"
                  style={{ strokeDasharray: len, strokeDashoffset: len, animationDelay: `${delay + i * 120}ms` }}
                />
                <circle cx={p.x} cy={p.y} r={8} fill="none" stroke="#fbbf24" strokeWidth={1.6} className="fh-hound-glow" style={{ animationDelay: `${delay + i * 120}ms` }} />
              </g>
            );
          })}
          <g transform={`translate(${hare.x} ${hare.y})`}>
            <circle r={22} fill="none" stroke="#f87171" strokeWidth={2} className="fh-cage" style={{ animationDelay: `${delay + 300}ms` }} />
            <circle r={7} fill="#7f1d1d" className="fh-caught" style={{ animationDelay: `${delay + 700}ms` }} />
          </g>
        </>
      ) : (
        <>
          {/* ウサギの勝ち: ウサギから光の柱と放射 */}
          <g transform={`translate(${hare.x} ${hare.y})`}>
            <rect x={-7} y={-110} width={14} height={220} fill="url(#fh-beam)" className="fh-beam" style={{ animationDelay: `${delay}ms` }} />
            {Array.from({ length: 10 }, (_, i) => (
              <line
                key={i}
                x1={0}
                y1={-10}
                x2={0}
                y2={-22}
                stroke="#fde68a"
                strokeWidth={1.6}
                strokeLinecap="round"
                transform={`rotate(${i * 36})`}
                className="fh-ray"
                style={{ animationDelay: `${delay + 120 + (i % 2) * 80}ms` }}
              />
            ))}
            <circle r={9} fill="none" stroke="#fde68a" strokeWidth={2} className="fh-win-ring" style={{ animationDelay: `${delay}ms` }} />
          </g>
        </>
      )}
      <defs>
        <linearGradient id="fh-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0" />
          <stop offset="50%" stopColor="#fde68a" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </linearGradient>
      </defs>
    </g>
  );
}

const FOX_HOUNDS_FX_CSS = `
.fh-slide {
  animation: fh-slide ${SLIDE_MS}ms cubic-bezier(0.3, 0.75, 0.3, 1) both;
}
@keyframes fh-slide {
  from { transform: translate(var(--dx), var(--dy)); }
  to { transform: translate(0px, 0px); }
}
.fh-lift { animation: fh-lift ${SLIDE_MS}ms ease-out both; }
@keyframes fh-lift {
  0% { transform: scale(1.25); }
  100% { transform: scale(1); }
}
.fh-hop { animation: fh-hop ${SLIDE_MS}ms ease-in-out both; }
@keyframes fh-hop {
  0% { transform: translateY(0) scale(1.1); }
  45% { transform: translateY(-9px) scale(1.25); }
  85% { transform: translateY(0) scale(0.92, 1.06); }
  100% { transform: translateY(0) scale(1); }
}
.fh-trail { opacity: 0; animation: fh-trail ${SLIDE_MS + 360}ms ease-out both; }
@keyframes fh-trail {
  0% { opacity: 0.55; }
  100% { opacity: 0; }
}
.fh-ripple { opacity: 0; animation: fh-ripple 440ms ease-out forwards; transform-box: fill-box; transform-origin: center; }
@keyframes fh-ripple {
  0% { opacity: 0.95; transform: scale(1); }
  100% { opacity: 0; transform: scale(2.2); }
}
.fh-net { animation: fh-net 380ms ease-out forwards; }
@keyframes fh-net { to { stroke-dashoffset: 0; } }
.fh-hound-glow { opacity: 0; transform-box: fill-box; transform-origin: center; animation: fh-hound-glow 900ms ease-out forwards; }
@keyframes fh-hound-glow {
  0% { opacity: 0; transform: scale(0.6); }
  35% { opacity: 1; transform: scale(1.15); }
  100% { opacity: 0.7; transform: scale(1); }
}
.fh-cage { opacity: 0; transform-box: fill-box; transform-origin: center; animation: fh-cage 700ms cubic-bezier(0.5, 0, 0.3, 1) forwards; }
@keyframes fh-cage {
  0% { opacity: 0; transform: scale(1.4); }
  30% { opacity: 1; }
  100% { opacity: 1; transform: scale(0.42); }
}
.fh-caught { opacity: 0; animation: fh-caught 1600ms ease-out forwards; }
@keyframes fh-caught {
  0% { opacity: 0; }
  20% { opacity: 0.55; }
  40% { opacity: 0.15; }
  60% { opacity: 0.5; }
  100% { opacity: 0.35; }
}
.fh-beam { opacity: 0; transform-box: fill-box; transform-origin: center; animation: fh-beam 1800ms ease-out forwards; }
@keyframes fh-beam {
  0% { opacity: 0; transform: scaleX(0.2); }
  25% { opacity: 1; transform: scaleX(1.3); }
  100% { opacity: 0; transform: scaleX(0.8); }
}
.fh-ray { opacity: 0; animation: fh-ray 900ms ease-out forwards; }
@keyframes fh-ray {
  0% { opacity: 0; stroke-dasharray: 0 12; }
  30% { opacity: 1; stroke-dasharray: 12 0; }
  100% { opacity: 0; stroke-dasharray: 12 0; }
}
.fh-win-ring { opacity: 0; transform-box: fill-box; transform-origin: center; animation: fh-win-ring 1200ms ease-out 2 forwards; }
@keyframes fh-win-ring {
  0% { opacity: 0; transform: scale(0.6); }
  30% { opacity: 1; transform: scale(1.1); }
  100% { opacity: 0; transform: scale(2); }
}
@media (prefers-reduced-motion: reduce) {
  .fh-fx { display: none; }
}
`;

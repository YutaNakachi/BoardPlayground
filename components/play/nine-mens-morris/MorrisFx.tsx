"use client";

import { useEffect, useState } from "react";
import { playerPieceClasses } from "@/lib/player-colors";
import {
  MORRIS_MILLS,
  MORRIS_XY,
  type Board,
  type Player,
} from "@/lib/play/nine-mens-morris";

/**
 * ナイン・メンズ・モリスの演出（表示専用。ゲーム状態は変えない）。
 * 前回の盤と今の盤を比べて「置いた・動かした・外した・ミルができた」を求め、
 * 盤に重ねた絶対配置のレイヤーで動かす。CPU の手でも同じ演出になる。
 */

const VIEW = 300;
const SLIDE_MS = 300;
const PLACE_MS = 260;

type MorrisFx = {
  id: number;
  kind: "place" | "move" | "remove";
  player: Player;
  from: number | null;
  /** place / move: 置いた点・着いた点。remove: 外された点 */
  to: number;
  /** この手でできたミル（3点の並び） */
  mills: number[][];
};

export type MorrisFinale = { id: number; winners: Player[]; cells: number[] };

function diffBoards(prev: Board, next: Board): Omit<MorrisFx, "id"> | null {
  if (prev.length !== next.length) return null;
  const vacated: number[] = [];
  const filled: number[] = [];
  for (let i = 0; i < next.length; i++) {
    if (prev[i] === next[i]) continue;
    if (prev[i] !== null && next[i] === null) vacated.push(i);
    else if (prev[i] === null && next[i] !== null) filled.push(i);
    else return null;
  }
  const millsAt = (point: number, player: Player) =>
    MORRIS_MILLS.filter((m) => m.includes(point) && m.every((p) => next[p] === player));

  if (filled.length === 1 && vacated.length === 0) {
    const to = filled[0]!;
    const player = next[to]!;
    return { kind: "place", player, from: null, to, mills: millsAt(to, player) };
  }
  if (filled.length === 1 && vacated.length === 1) {
    const to = filled[0]!;
    const from = vacated[0]!;
    const player = next[to]!;
    if (prev[from] !== player) return null;
    return { kind: "move", player, from, to, mills: millsAt(to, player) };
  }
  if (filled.length === 0 && vacated.length === 1) {
    const to = vacated[0]!;
    return { kind: "remove", player: prev[to]!, from: null, to, mills: [] };
  }
  return null;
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

export function useMorrisFx(board: Board, winners: number[] | null) {
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const winnerKey = winners ? winners.join(",") : "";
  const [prevWinnerKey, setPrevWinnerKey] = useState(winnerKey);
  const [fx, setFx] = useState<MorrisFx | null>(null);
  const [finale, setFinale] = useState<MorrisFinale | null>(null);

  if (prevBoard !== board) {
    setPrevBoard(board);
    const next = reduced ? null : diffBoards(prevBoard, board);
    if (next) {
      setFx({ ...next, id: (fx?.id ?? 0) + 1 });
    } else if (prevBoard.some((p, i) => p !== board[i])) {
      setFx(null);
    }
  }
  if (prevWinnerKey !== winnerKey) {
    setPrevWinnerKey(winnerKey);
    if (winners && winners.length > 0 && !reduced) {
      const ws = winners as Player[];
      setFinale({
        id: (finale?.id ?? 0) + 1,
        winners: ws,
        cells: board.flatMap((p, i) => (p !== null && ws.includes(p) ? [i] : [])),
      });
    } else {
      setFinale(null);
    }
  }

  const fxId = fx?.id;
  const fxMill = (fx?.mills.length ?? 0) > 0;
  useEffect(() => {
    if (fxId == null) return;
    const t = window.setTimeout(
      () => setFx((cur) => (cur?.id === fxId ? null : cur)),
      fxMill ? 1900 : 700
    );
    return () => window.clearTimeout(t);
  }, [fxId, fxMill]);

  const finaleId = finale?.id;
  useEffect(() => {
    if (finaleId == null) return;
    const t = window.setTimeout(
      () => setFinale((cur) => (cur?.id === finaleId ? null : cur)),
      3200
    );
    return () => window.clearTimeout(t);
  }, [finaleId]);

  return { fx, finale };
}

/** 演出中に本物の駒を隠す点（置いた・着いた点。ミルの光は残す） */
export function isMorrisFxTarget(fx: MorrisFx | null, index: number) {
  return fx != null && fx.kind !== "remove" && fx.to === index;
}

const pct = (v: number) => `${(v / VIEW) * 100}%`;

const PIECE_SIZE = "h-7 w-7 sm:h-8 sm:w-8";

function Piece({ player, x, y, className = "", style }: { player: Player; x: number; y: number; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      className="absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: pct(x), top: pct(y) }}
    >
      <span
        className={`block rounded-full ${PIECE_SIZE} ${playerPieceClasses(player)} ${className}`}
        style={style}
      />
    </span>
  );
}

const MILL_STROKE: Record<Player, string> = { 0: "#ffc2d4", 1: "#bae6fd" };
const MILL_GLOW: Record<Player, string> = { 0: "#ff5c8a", 1: "#38bdf8" };

/** ミルの線の光。駒の下に出すため、盤の線（SVG）の直後・点のボタンより前に置く */
export function MorrisMillGlow({ fx }: { fx: MorrisFx | null }) {
  if (!fx || fx.mills.length === 0) return null;
  const arriveMs = fx.kind === "move" ? SLIDE_MS : PLACE_MS;
  return (
    <div className="mm-fx pointer-events-none absolute inset-0" aria-hidden>
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <filter id="mm-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        {fx.mills.map((mill) => {
          const [a, , c] = mill as [number, number, number];
          const [x1, y1] = MORRIS_XY[a]!;
          const [x2, y2] = MORRIS_XY[c]!;
          const len = Math.hypot(x2 - x1, y2 - y1);
          return (
            <g key={`${fx.id}-${mill.join("-")}`} style={{ animationDelay: `${arriveMs}ms` }} className="mm-mill">
              <line
                x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={MILL_GLOW[fx.player]}
                strokeWidth="14"
                strokeLinecap="round"
                filter="url(#mm-glow)"
                className="mm-mill-draw"
                style={{ strokeDasharray: len, strokeDashoffset: len, animationDelay: `${arriveMs}ms` } as React.CSSProperties}
              />
              <line
                x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={MILL_STROKE[fx.player]}
                strokeWidth="5"
                strokeLinecap="round"
                className="mm-mill-draw"
                style={{ strokeDasharray: len, strokeDashoffset: len, animationDelay: `${arriveMs}ms` } as React.CSSProperties}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** 盤（正方形の点の並び）にぴったり重ねるレイヤー。親は relative にする */
export function MorrisFxLayer({ fx, finale }: { fx: MorrisFx | null; finale: MorrisFinale | null }) {
  const arriveMs = fx?.kind === "move" ? SLIDE_MS : PLACE_MS;
  return (
    <div className="mm-fx pointer-events-none absolute inset-0 z-20" aria-hidden>
      <style>{MORRIS_FX_CSS}</style>


      {/* ミルの3点が光る */}
      {fx
        ? [...new Set(fx.mills.flat())].map((p, i) => {
            const [x, y] = MORRIS_XY[p]!;
            return (
              <span
                key={`mp-${fx.id}-${p}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: pct(x), top: pct(y) }}
              >
                <span
                  className={`mm-mill-point block rounded-full ${PIECE_SIZE}`}
                  style={
                    {
                      "--mm-c": MILL_GLOW[fx.player],
                      animationDelay: `${arriveMs + 120 + i * 90}ms`,
                    } as React.CSSProperties
                  }
                />
              </span>
            );
          })
        : null}

      {fx?.kind === "remove" ? (
        <>
          <Piece player={fx.player} x={MORRIS_XY[fx.to]![0]} y={MORRIS_XY[fx.to]![1]} className="mm-remove" />
          <span
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: pct(MORRIS_XY[fx.to]![0]), top: pct(MORRIS_XY[fx.to]![1]) }}
          >
            <span className={`mm-remove-ring block rounded-full ${PIECE_SIZE}`} />
          </span>
        </>
      ) : null}

      {fx && fx.kind !== "remove" ? (
        <>
          <span
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: pct(MORRIS_XY[fx.to]![0]), top: pct(MORRIS_XY[fx.to]![1]) }}
          >
            <span
              className={`mm-ripple block rounded-full ${PIECE_SIZE}`}
              style={{ animationDelay: `${arriveMs - 20}ms` }}
            />
          </span>
          <span
            key={`mv-${fx.id}`}
            className={`absolute inset-0 ${fx.kind === "move" ? "mm-slide" : ""}`}
            style={
              fx.from != null
                ? ({
                    "--dx": pct(MORRIS_XY[fx.from]![0] - MORRIS_XY[fx.to]![0]),
                    "--dy": pct(MORRIS_XY[fx.from]![1] - MORRIS_XY[fx.to]![1]),
                    animationDuration: `${SLIDE_MS}ms`,
                  } as React.CSSProperties)
                : undefined
            }
          >
            <Piece
              player={fx.player}
              x={MORRIS_XY[fx.to]![0]}
              y={MORRIS_XY[fx.to]![1]}
              className={fx.kind === "place" ? "mm-place" : "mm-lift"}
              style={{ animationDuration: `${arriveMs}ms` }}
            />
          </span>
        </>
      ) : null}

      {finale ? (
        <span key={`fin-${finale.id}`} className="absolute inset-0">
          <span className="absolute inset-0 overflow-hidden rounded-xl">
            <span className="mm-sweep absolute inset-y-0 -left-1/2 w-1/2" />
          </span>
          {finale.cells.map((cell, i) => (
            <span
              key={cell}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: pct(MORRIS_XY[cell]![0]), top: pct(MORRIS_XY[cell]![1]) }}
            >
              <span
                className={`mm-win block rounded-full ${PIECE_SIZE}`}
                style={{ animationDelay: `${300 + i * 80}ms` }}
              />
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}

const MORRIS_FX_CSS = `
.mm-slide {
  z-index: 3;
  animation-name: mm-slide;
  animation-timing-function: cubic-bezier(0.3, 0.75, 0.3, 1);
  animation-fill-mode: both;
}
@keyframes mm-slide {
  from { transform: translate(var(--dx), var(--dy)); }
  to { transform: translate(0, 0); }
}
.mm-lift { animation-name: mm-lift; animation-fill-mode: both; animation-timing-function: ease-out; }
@keyframes mm-lift {
  0% { transform: scale(1.15); box-shadow: 0 10px 14px rgba(0,0,0,0.5); }
  80% { transform: scale(1.05); }
  100% { transform: scale(1); }
}
.mm-place { animation-name: mm-place; animation-fill-mode: both; animation-timing-function: cubic-bezier(0.5, 0, 0.75, 0); }
@keyframes mm-place {
  0% { opacity: 0; transform: translateY(-40%) scale(1.7); }
  45% { opacity: 1; }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
.mm-ripple {
  opacity: 0;
  border: 2px solid rgba(255, 244, 214, 0.9);
  animation: mm-ripple 440ms ease-out forwards;
}
@keyframes mm-ripple {
  0% { opacity: 0.95; transform: scale(0.8); }
  100% { opacity: 0; transform: scale(2.1); }
}
.mm-mill { opacity: 1; animation: mm-mill-fade 1500ms ease-in-out forwards; }
@keyframes mm-mill-fade {
  0%, 70% { opacity: 1; }
  100% { opacity: 0; }
}
.mm-mill-draw { animation: mm-mill-draw 360ms ease-out forwards; }
@keyframes mm-mill-draw {
  to { stroke-dashoffset: 0; }
}
.mm-mill-point {
  opacity: 0;
  box-shadow: 0 0 0 3px var(--mm-c), 0 0 22px 6px var(--mm-c);
  animation: mm-mill-point 1100ms ease-out forwards;
}
@keyframes mm-mill-point {
  0% { opacity: 0; transform: scale(0.7); }
  25% { opacity: 1; transform: scale(1.25); }
  55% { opacity: 0.85; transform: scale(1.05); }
  100% { opacity: 0; transform: scale(1.5); }
}
.mm-remove { animation: mm-remove 520ms ease-in forwards; }
@keyframes mm-remove {
  0% { opacity: 1; transform: scale(1); filter: brightness(1); }
  25% { opacity: 1; transform: scale(1.18); filter: brightness(1.8) saturate(0.4); }
  100% { opacity: 0; transform: scale(0.2); filter: brightness(1) saturate(0); }
}
.mm-remove-ring {
  opacity: 0;
  box-shadow: 0 0 0 2px rgba(248,113,113,0.95), 0 0 16px rgba(248,113,113,0.7);
  animation: mm-remove-ring 520ms ease-out forwards;
}
@keyframes mm-remove-ring {
  0% { opacity: 1; transform: scale(0.9); }
  100% { opacity: 0; transform: scale(2); }
}
.mm-sweep {
  background: linear-gradient(100deg, transparent 0%, rgba(253,230,138,0) 20%, rgba(253,230,138,0.35) 50%, rgba(253,230,138,0) 80%, transparent 100%);
  animation: mm-sweep 1400ms ease-in-out 150ms both;
}
@keyframes mm-sweep {
  from { transform: translateX(0) skewX(-12deg); }
  to { transform: translateX(400%) skewX(-12deg); }
}
.mm-win {
  opacity: 0;
  box-shadow: 0 0 0 2px rgba(253,230,138,0.95), 0 0 18px 4px rgba(251,191,36,0.6);
  animation: mm-win 1300ms ease-out both;
}
@keyframes mm-win {
  0% { opacity: 0; transform: scale(0.6); }
  35% { opacity: 1; transform: scale(1.15); }
  100% { opacity: 0; transform: scale(1.6); }
}
@media (prefers-reduced-motion: reduce) {
  .mm-fx { display: none; }
}
`;

"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { DEJARIK_NODE_POS } from "@/lib/play/dejarik/board";
import { BOARD_CX, BOARD_CY } from "@/lib/play/dejarik/board-visual";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import type { DejarikPiece, DejarikState } from "@/lib/play/dejarik/state";
import { DejarikCreatureToken } from "@/components/play/dejarik/DejarikCreatureToken";

/**
 * ホロチェスの演出。前の state と次の state の差（動いた駒・消えた駒・現れた駒）から組み立てるので、
 * CPU・オンラインの相手の手でも同じ演出が出る。ゲームロジックには触れない。
 */

const VIEW = 200;
/** 攻撃のエネルギー弾が届くまで */
const BOLT_MS = 230;
const GLIDE_MS = 380;

type Glide = { pieceId: number; from: number; to: number; delay: number; teleport: boolean };
type Particle = { dx: number; dy: number; size: number; delay: number; dur: number };

export type DejarikFxEvent = {
  id: number;
  glides: Glide[];
  bolt: { from: number; to: number; color: string; points: string } | null;
  victims: { piece: DejarikPiece; cell: number; particles: Particle[] }[];
  placed: { pieceId: number; cell: number }[];
  finale: { winner: number } | null;
};

function pct(v: number): string {
  return `${(v / VIEW) * 100}%`;
}

function polar(cell: number): { r: number; a: number } {
  const [x, y] = DEJARIK_NODE_POS[cell];
  return { r: Math.hypot(x - BOARD_CX, y - BOARD_CY), a: Math.atan2(y - BOARD_CY, x - BOARD_CX) };
}

function angleDelta(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** 円盤に沿って動く経路（半径と角度を補間）。中心近くを通るときは直線にする */
function glidePath(from: number, to: number, steps = 14): [number, number][] {
  const a = polar(from);
  const b = polar(to);
  const [fx, fy] = DEJARIK_NODE_POS[from];
  const [tx, ty] = DEJARIK_NODE_POS[to];
  const straight = a.r < 12 || b.r < 12;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    if (straight) return [fx + (tx - fx) * t, fy + (ty - fy) * t];
    const r = a.r + (b.r - a.r) * t;
    const ang = a.a + angleDelta(a.a, b.a) * t;
    return [BOARD_CX + Math.cos(ang) * r, BOARD_CY + Math.sin(ang) * r];
  });
}

function jaggedBolt(from: number, to: number): string {
  const [x0, y0] = DEJARIK_NODE_POS[from];
  const [x1, y1] = DEJARIK_NODE_POS[to];
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = -(y1 - y0) / len;
  const ny = (x1 - x0) / len;
  const segs = Math.max(4, Math.round(len / 9));
  const pts: string[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const j = i === 0 || i === segs ? 0 : (Math.random() - 0.5) * 7;
    pts.push(`${(x0 + (x1 - x0) * t + nx * j).toFixed(2)},${(y0 + (y1 - y0) * t + ny * j).toFixed(2)}`);
  }
  return pts.join(" ");
}

function makeParticles(n: number): Particle[] {
  return Array.from({ length: n }, () => ({
    dx: (Math.random() - 0.5) * 16,
    dy: -(6 + Math.random() * 18),
    size: 0.9 + Math.random() * 1.6,
    delay: Math.random() * 260,
    dur: 600 + Math.random() * 450,
  }));
}

function pieceCells(state: DejarikState): Map<number, number> {
  const m = new Map<number, number>();
  state.cells.forEach((id, cell) => {
    if (id !== null) m.set(id, cell);
  });
  return m;
}

export function deriveDejarikFx(
  id: number,
  prev: DejarikState,
  next: DejarikState
): DejarikFxEvent | null {
  const before = pieceCells(prev);
  const after = pieceCells(next);
  const removed = [...before.keys()].filter((p) => !after.has(p));
  const added = [...after.keys()].filter((p) => !before.has(p));
  // 新しい対局・巻き戻しなど大きな変化は演出しない
  if (removed.length > 1 || added.length > 1) return null;

  const moved = [...after.entries()].filter(
    ([p, cell]) => before.has(p) && before.get(p) !== cell
  );
  const victims = removed.map((p) => ({
    piece: prev.pieces[p],
    cell: before.get(p)!,
    particles: makeParticles(16),
  }));
  const attackerEntry =
    victims.length === 1 ? moved.find(([, cell]) => cell === victims[0].cell) : undefined;

  const glides: Glide[] = moved.map(([p, to]) => {
    const from = before.get(p)!;
    const turn = Math.abs(angleDelta(polar(from).a, polar(to).a));
    const teleport = polar(from).r > 12 && polar(to).r > 12 && turn > (Math.PI * 2) / 3;
    return { pieceId: p, from, to, delay: attackerEntry?.[0] === p ? BOLT_MS : 0, teleport };
  });

  const bolt =
    attackerEntry && victims[0]
      ? {
          from: before.get(attackerEntry[0])!,
          to: victims[0].cell,
          color: getPlayerTurnStyle(prev.pieces[attackerEntry[0]].owner).fill,
          points: jaggedBolt(before.get(attackerEntry[0])!, victims[0].cell),
        }
      : null;

  const finale =
    next.phase === "game-over" && prev.phase !== "game-over" && next.winner !== null
      ? { winner: next.winner }
      : null;

  if (glides.length === 0 && victims.length === 0 && added.length === 0 && !finale) return null;
  return {
    id,
    glides,
    bolt,
    victims,
    placed: added.map((p) => ({ pieceId: p, cell: after.get(p)! })),
    finale,
  };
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

/** state の変化を見て演出イベントを出す（描画前に判定し、駒の跳びを防ぐ） */
export function useDejarikFx(
  state: DejarikState,
  enabled: boolean,
  tokenEls: React.MutableRefObject<Map<number, HTMLDivElement>>
): DejarikFxEvent | null {
  const reduced = usePrefersReducedMotion();
  const prevRef = useRef<DejarikState | null>(null);
  const seq = useRef(0);
  const [fx, setFx] = useState<DejarikFxEvent | null>(null);

  useLayoutEffect(() => {
    const prev = prevRef.current;
    prevRef.current = state;
    if (!enabled || reduced || !prev || prev === state) return;
    seq.current += 1;
    const ev = deriveDejarikFx(seq.current, prev, state);
    if (!ev) return;
    setFx(ev);

    const anims: Animation[] = [];
    for (const g of ev.glides) {
      const el = tokenEls.current.get(g.pieceId);
      if (!el) continue;
      if (g.teleport) {
        const [fx0, fy0] = DEJARIK_NODE_POS[g.from];
        const [tx, ty] = DEJARIK_NODE_POS[g.to];
        anims.push(
          el.animate(
            [
              { left: pct(fx0), top: pct(fy0), opacity: 1, filter: "brightness(1)" },
              { left: pct(fx0), top: pct(fy0), opacity: 0.2, filter: "brightness(2.2)", offset: 0.18 },
              { left: pct(fx0), top: pct(fy0), opacity: 0.9, offset: 0.26 },
              { left: pct(fx0), top: pct(fy0), opacity: 0, offset: 0.42 },
              { left: pct(tx), top: pct(ty), opacity: 0, offset: 0.58 },
              { left: pct(tx), top: pct(ty), opacity: 0.85, filter: "brightness(2.2)", offset: 0.74 },
              { left: pct(tx), top: pct(ty), opacity: 0.3, offset: 0.82 },
              { left: pct(tx), top: pct(ty), opacity: 1, filter: "brightness(1)" },
            ],
            { duration: 560, delay: g.delay, fill: "backwards", easing: "linear" }
          )
        );
        continue;
      }
      const path = glidePath(g.from, g.to);
      anims.push(
        el.animate(
          path.map(([x, y]) => ({ left: pct(x), top: pct(y) })),
          {
            duration: GLIDE_MS,
            delay: g.delay,
            fill: "backwards",
            easing: "cubic-bezier(0.45, 0, 0.25, 1)",
          }
        )
      );
    }
    for (const { pieceId: p } of ev.placed) {
      const el = tokenEls.current.get(p);
      if (!el) continue;
      anims.push(
        el.animate(
          [
            { clipPath: "inset(48% 0 48% 0)", opacity: 0.2, filter: "brightness(2.6) saturate(0.3)" },
            { clipPath: "inset(0 0 0 0)", opacity: 0.85, filter: "brightness(1.8) saturate(0.6)", offset: 0.55 },
            { clipPath: "inset(0 0 0 0)", opacity: 0.55, offset: 0.68 },
            { clipPath: "inset(0 0 0 0)", opacity: 1, filter: "brightness(1) saturate(1)" },
          ],
          { duration: 520, easing: "ease-out" }
        )
      );
    }
    if (ev.finale) {
      for (const [pid, piece] of Object.entries(state.pieces)) {
        if (piece.owner !== ev.finale.winner) continue;
        const el = tokenEls.current.get(Number(pid));
        if (!el) continue;
        anims.push(
          el.animate(
            [
              { filter: "brightness(1) drop-shadow(0 0 0 rgba(165,243,252,0))" },
              { filter: "brightness(1.7) drop-shadow(0 0 6px rgba(165,243,252,0.9))", offset: 0.3 },
              { filter: "brightness(1) drop-shadow(0 0 0 rgba(165,243,252,0))", offset: 0.6 },
              { filter: "brightness(1.5) drop-shadow(0 0 5px rgba(165,243,252,0.8))", offset: 0.8 },
              { filter: "brightness(1) drop-shadow(0 0 0 rgba(165,243,252,0))" },
            ],
            { duration: 1400, delay: 650, easing: "ease-in-out" }
          )
        );
      }
    }
    return () => {
      for (const a of anims) a.finish();
    };
  }, [state, enabled, reduced, tokenEls]);

  useEffect(() => {
    if (!fx) return;
    const t = window.setTimeout(
      () => setFx((cur) => (cur?.id === fx.id ? null : cur)),
      fx.finale ? 2400 : 1300
    );
    return () => window.clearTimeout(t);
  }, [fx]);

  return fx;
}

export const DEJARIK_FX_CSS = `
@keyframes dj-flicker {
  0%, 100% { opacity: 1; }
  41% { opacity: 1; }
  42% { opacity: 0.72; }
  43% { opacity: 1; }
  44.5% { opacity: 0.84; }
  45.5% { opacity: 1; }
  87% { opacity: 1; }
  87.6% { opacity: 0.78; }
  88.4% { opacity: 1; }
}
@keyframes dj-scan {
  from { background-position: 0 0, 0 -140%; }
  to { background-position: 0 12px, 0 240%; }
}
@keyframes dj-bolt {
  0% { stroke-dashoffset: 1; opacity: 1; }
  55% { stroke-dashoffset: 0; opacity: 1; }
  62% { opacity: 0.35; }
  70% { opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 0; }
}
@keyframes dj-hit {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2); }
  20% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.8); }
}
@keyframes dj-ring {
  0% { opacity: 0.9; r: 2; }
  100% { opacity: 0; r: 18; }
}
@keyframes dj-dissolve {
  0% { opacity: 1; filter: brightness(1); clip-path: inset(0 0 0 0); transform: translate(-50%, -50%); }
  14% { filter: brightness(2.8) saturate(0.2); transform: translate(calc(-50% + 1px), -50%); }
  22% { opacity: 0.6; transform: translate(calc(-50% - 1px), -50%); }
  30% { opacity: 0.95; filter: brightness(1.8) saturate(0.4) hue-rotate(-30deg); }
  100% { opacity: 0; filter: brightness(1.6) saturate(0) blur(1px); clip-path: inset(0 0 100% 0); transform: translate(-50%, calc(-50% - 4%)) scaleX(1.08); }
}
@keyframes dj-particle {
  0% { opacity: 0; transform: translate(0, 0) scale(1); }
  15% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--dj-dx), var(--dj-dy)) scale(0.3); }
}
@keyframes dj-project {
  0% { opacity: 0; transform: translate(-50%, -50%) scaleY(0.1); }
  30% { opacity: 0.9; transform: translate(-50%, -50%) scaleY(1); }
  100% { opacity: 0; transform: translate(-50%, -50%) scaleY(1.2); }
}
@keyframes dj-wave {
  0% { opacity: 0.85; r: 4; stroke-width: 2.4; }
  100% { opacity: 0; r: 96; stroke-width: 0.4; }
}
.dj-holo { animation: dj-flicker 6.5s linear infinite; }
.dj-scan { animation: dj-scan 2.8s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .dj-holo, .dj-scan, .dj-anim { animation: none !important; }
  .dj-fx { display: none; }
}
`;

/** 盤（トークン層）の上に重ねる演出 */
export function DejarikFxOverlay({ fx, tokenPct }: { fx: DejarikFxEvent; tokenPct: number }) {
  return (
    <div className="dj-fx pointer-events-none absolute inset-0 z-10" aria-hidden>
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 h-full w-full overflow-visible">
        {fx.bolt ? (
          <g style={{ mixBlendMode: "screen" }}>
            <polyline
              className="dj-anim"
              points={fx.bolt.points}
              fill="none"
              stroke={fx.bolt.color}
              strokeWidth={4.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray="1"
              opacity={0.55}
              style={{ filter: "blur(1.6px)", animation: `dj-bolt ${BOLT_MS + 260}ms linear both` }}
            />
            <polyline
              className="dj-anim"
              points={fx.bolt.points}
              fill="none"
              stroke="#f0fdff"
              strokeWidth={1.3}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray="1"
              style={{ animation: `dj-bolt ${BOLT_MS + 260}ms linear both` }}
            />
          </g>
        ) : null}
        {fx.finale
          ? [0, 260, 520].map((d) => (
              <circle
                key={d}
                className="dj-anim"
                cx={BOARD_CX}
                cy={BOARD_CY}
                r={4}
                fill="none"
                stroke={getPlayerTurnStyle(fx.finale!.winner).fill}
                style={{
                  filter: `drop-shadow(0 0 2.5px ${getPlayerTurnStyle(fx.finale!.winner).fill})`,
                  animation: `dj-wave 1300ms cubic-bezier(0.2, 0.6, 0.3, 1) ${500 + d}ms both`,
                }}
              />
            ))
          : null}
      </svg>

      {fx.victims.map((v) => {
        const [x, y] = DEJARIK_NODE_POS[v.cell];
        const face = (Math.atan2(BOARD_CY - y, BOARD_CX - x) * 180) / Math.PI + 90;
        const delay = fx.bolt ? BOLT_MS - 30 : 0;
        const victimColor = getPlayerTurnStyle(v.piece.owner).fill;
        return (
          <div key={`v${v.piece.id}`}>
            <div
              className="dj-anim absolute aspect-square"
              style={{
                left: pct(x),
                top: pct(y),
                width: `${tokenPct}%`,
                animation: `dj-dissolve 760ms ease-in ${delay}ms both`,
              }}
            >
              <DejarikCreatureToken type={v.piece.type} faceDeg={face} baseColor={victimColor} />
            </div>
            <span
              className="dj-anim absolute aspect-square rounded-full"
              style={{
                left: pct(x),
                top: pct(y),
                width: `${tokenPct * 1.2}%`,
                background:
                  "radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(165,243,252,0.8) 25%, rgba(34,211,238,0.35) 50%, transparent 70%)",
                mixBlendMode: "screen",
                animation: `dj-hit 520ms ease-out ${delay}ms both`,
              }}
            />
            {v.particles.map((p, i) => (
              <span
                key={i}
                className="dj-anim absolute rounded-[1px]"
                style={
                  {
                    left: `calc(${pct(x)} + ${(i % 5) - 2}%)`,
                    top: `calc(${pct(y)} + ${(i % 3) - 1}%)`,
                    width: `${p.size * 0.5}%`,
                    height: `${p.size * 0.5}%`,
                    background: i % 3 === 0 ? "#ecfeff" : i % 3 === 1 ? "#67e8f9" : victimColor,
                    boxShadow: "0 0 4px rgba(103,232,249,0.9)",
                    "--dj-dx": `${p.dx * 2}px`,
                    "--dj-dy": `${p.dy * 2}px`,
                    animation: `dj-particle ${p.dur}ms ease-out ${delay + 120 + p.delay}ms both`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        );
      })}

      {fx.placed.map(({ pieceId, cell }) => {
        const [x, y] = DEJARIK_NODE_POS[cell];
        return (
          <span
            key={`p${pieceId}`}
            className="dj-anim absolute"
            style={{
              left: pct(x),
              top: pct(y),
              width: `${tokenPct * 0.9}%`,
              height: `${tokenPct * 1.5}%`,
              background:
                "linear-gradient(to top, rgba(165,243,252,0.0) 0%, rgba(165,243,252,0.55) 45%, rgba(236,254,255,0.85) 50%, rgba(165,243,252,0.55) 55%, rgba(165,243,252,0) 100%)",
              borderRadius: "40%",
              filter: "blur(1px)",
              mixBlendMode: "screen",
              animation: "dj-project 560ms ease-out both",
            }}
          />
        );
      })}
    </div>
  );
}

"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import type {
  Facing,
  SenkaiAction,
  SenkaiPiece,
  SenkaiState,
} from "@/lib/play/senkai-senki";

/**
 * 砲塔戦棋の演出（移動のスライド・旋回・射撃・体当たり・指揮車撃破）。
 * ゲームロジックには触れず、適用前後の state と行動から見た目だけを組み立てる。
 */

export type CellBox = { x: number; y: number; size: number };

export type SenkaiFx = {
  id: number;
  kind: "move" | "ram" | "shoot" | "rotate";
  actor: SenkaiPiece;
  /** 行動した駒の元のマス */
  from: number;
  /** 移動先・体当たり先・射撃で撃たれたマス（旋回では from と同じ） */
  to: number;
  fromFacing: Facing;
  /** 撃破された駒（行動側の特攻車を含む） */
  victims: { piece: SenkaiPiece; cell: number }[];
  /** 行動側の駒が体当たりで消えた（特攻車） */
  actorDies: boolean;
  /** 指揮車を撃破した（勝負あり） */
  finale: boolean;
  /** 演出開始時の盤とマスの位置（盤の左上基準 px） */
  board: { w: number; h: number };
  cells: CellBox[];
  debris: Debris[];
};

type Debris = { dx: number; dy: number; rot: number; size: number; delay: number; dark: boolean };

/** 移動スライドの長さ（体当たりの着弾タイミングもこれ） */
export const SLIDE_MS = 230;
/** 射撃の弾が届くまで */
export const SHOT_TRAVEL_MS = 170;
/** 演出オーバーレイを片付けるまで */
export const FX_CLEAR_MS = 1150;
export const FINALE_CLEAR_MS = 1700;

const FACING_VEC: Record<Facing, [number, number]> = {
  0: [0, -1],
  1: [1, 0],
  2: [0, 1],
  3: [-1, 0],
};

const FACING_DEG: Record<Facing, number> = { 0: 0, 1: 90, 2: 180, 3: 270 };

function makeDebris(count: number, spread: number): Debris[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
    const dist = spread * (0.55 + Math.random() * 0.6);
    return {
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist - spread * 0.15,
      rot: (Math.random() - 0.5) * 720,
      size: 2 + Math.random() * 3.5,
      delay: Math.random() * 60,
      dark: Math.random() < 0.45,
    };
  });
}

/** 盤とマスの位置を測る（演出の座標に使う） */
export function measureBoard(
  board: HTMLElement | null,
  cellEls: (HTMLElement | null)[]
): { board: { w: number; h: number }; cells: CellBox[] } | null {
  if (!board) return null;
  const b = board.getBoundingClientRect();
  if (b.width === 0) return null;
  const cells = cellEls.map((el) => {
    if (!el) return { x: 0, y: 0, size: 0 };
    const r = el.getBoundingClientRect();
    return {
      x: r.left - b.left + r.width / 2,
      y: r.top - b.top + r.height / 2,
      size: r.width,
    };
  });
  return { board: { w: b.width, h: b.height }, cells };
}

/** 適用前後の state と行動から演出を組み立てる（CPU の手も同じ経路） */
export function buildSenkaiFx(
  id: number,
  prev: SenkaiState,
  pieceId: number,
  action: SenkaiAction,
  next: SenkaiState,
  geom: { board: { w: number; h: number }; cells: CellBox[] }
): SenkaiFx | null {
  const actor = prev.pieces[pieceId];
  if (!actor) return null;
  const from = prev.cells.findIndex((c) => c === pieceId);
  if (from < 0) return null;

  const victims: SenkaiFx["victims"] = [];
  for (const [idStr, p] of Object.entries(prev.pieces)) {
    const pid = Number(idStr);
    if (pid === pieceId) continue;
    if (!next.pieces[pid]) {
      victims.push({ piece: p, cell: prev.cells.findIndex((c) => c === pid) });
    }
  }
  const actorDies = !next.pieces[pieceId];
  const finale = next.gameOver && victims.some((v) => v.piece.type === "command");

  let kind: SenkaiFx["kind"];
  let to = from;
  if (action.kind === "rotate") {
    kind = "rotate";
  } else if (action.kind === "move") {
    to = action.to;
    kind = victims.length > 0 ? "ram" : "move";
  } else {
    kind = "shoot";
    to = victims[0]?.cell ?? from;
  }

  const big = finale ? 1.7 : 1;
  const cellSize = geom.cells[to]?.size ?? 40;
  return {
    id,
    kind,
    actor,
    from,
    to,
    fromFacing: actor.facing,
    victims,
    actorDies,
    finale,
    board: geom.board,
    cells: geom.cells,
    debris: victims.length > 0 ? makeDebris(finale ? 20 : 11, cellSize * 0.95 * big) : [],
  };
}

/** 着弾（撃破）までの時間 */
export function impactDelay(fx: SenkaiFx): number {
  if (fx.kind === "shoot") return SHOT_TRAVEL_MS;
  if (fx.kind === "ram") return Math.round(SLIDE_MS * 0.85);
  return 0;
}

/** 生き残った行動駒のマスに付けるアニメーション（スライド・反動） */
export function actorWrapperStyle(
  fx: SenkaiFx | null,
  pieceId: number
): CSSProperties | undefined {
  if (!fx || fx.actor.id !== pieceId || fx.actorDies) return undefined;
  if (fx.kind === "move" || fx.kind === "ram") {
    const a = fx.cells[fx.from];
    const b = fx.cells[fx.to];
    if (!a || !b) return undefined;
    return {
      ["--ss-dx" as string]: `${a.x - b.x}px`,
      ["--ss-dy" as string]: `${a.y - b.y}px`,
      animation: `ss-slide ${SLIDE_MS}ms cubic-bezier(0.45, 0, 0.2, 1) both${
        fx.kind === "ram" ? `, ss-bump 260ms ease-out ${Math.round(SLIDE_MS * 0.85)}ms` : ""
      }`,
      zIndex: 25,
    };
  }
  if (fx.kind === "shoot") {
    const [vx, vy] = FACING_VEC[fx.actor.facing];
    return {
      ["--ss-rx" as string]: `${-vx * 5}px`,
      ["--ss-ry" as string]: `${-vy * 5}px`,
      animation: "ss-recoil 320ms cubic-bezier(0.2, 0.9, 0.3, 1) both",
    };
  }
  return undefined;
}

/** 旋回で砲塔（駒画像）を前の向きから回す */
export function turnStyle(
  fx: SenkaiFx | null,
  piece: SenkaiPiece
): CSSProperties | undefined {
  if (!fx || fx.kind !== "rotate" || fx.actor.id !== piece.id) return undefined;
  const d = (piece.facing - fx.fromFacing + 4) % 4;
  if (d === 0) return undefined;
  const delta = d === 1 ? 90 : d === 3 ? -90 : 180;
  const toDeg = FACING_DEG[piece.facing];
  return {
    ["--ss-from" as string]: `${toDeg - delta}deg`,
    ["--ss-to" as string]: `${toDeg}deg`,
    animation: `ss-turn ${d === 2 ? 520 : 400}ms cubic-bezier(0.3, 1.35, 0.5, 1) both`,
  };
}

export const SENKAI_FX_CSS = `
@keyframes ss-slide {
  from { transform: translate(var(--ss-dx), var(--ss-dy)); }
  to { transform: translate(0, 0); }
}
@keyframes ss-bump {
  0% { scale: 1; }
  30% { scale: 1.12; }
  100% { scale: 1; }
}
@keyframes ss-recoil {
  0% { transform: translate(0, 0); }
  18% { transform: translate(var(--ss-rx), var(--ss-ry)); }
  100% { transform: translate(0, 0); }
}
@keyframes ss-turn {
  from { transform: rotate(var(--ss-from)); }
  to { transform: rotate(var(--ss-to)); }
}
@keyframes ss-turn-glow {
  0% { opacity: 0; transform: rotate(0deg) scale(0.7); }
  30% { opacity: 1; }
  100% { opacity: 0; transform: rotate(var(--ss-spin)) scale(1.05); }
}
@keyframes ss-flash {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  12% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.5); }
}
@keyframes ss-trace {
  0% { stroke-dashoffset: 1; opacity: 1; }
  70% { stroke-dashoffset: 0; opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 0; }
}
@keyframes ss-bullet {
  0% { transform: translate(0, 0); opacity: 1; }
  92% { opacity: 1; }
  100% { transform: translate(var(--ss-bx), var(--ss-by)); opacity: 0; }
}
@keyframes ss-boom {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.15); }
  15% { opacity: 1; transform: translate(-50%, -50%) scale(0.9); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.6); }
}
@keyframes ss-ring {
  0% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.2); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(2.1); }
}
@keyframes ss-debris {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(0deg); }
  70% { opacity: 1; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--ss-px)), calc(-50% + var(--ss-py))) rotate(var(--ss-pr)); }
}
@keyframes ss-smoke {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.4); }
  25% { opacity: 0.7; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--ss-sx)), calc(-50% - var(--ss-sy))) scale(1.6); }
}
@keyframes ss-ghost {
  0% { opacity: 1; transform: translate(0, 0); filter: brightness(1); }
  8% { transform: translate(-2px, 1px); filter: brightness(2.6); }
  16% { transform: translate(2px, -1px); }
  24% { transform: translate(-1px, -1px); filter: brightness(1.6) saturate(0.4); }
  100% { opacity: 0; transform: translate(0, 2px) scale(0.75); filter: brightness(0.4) saturate(0); }
}
@keyframes ss-ghost-slide {
  from { transform: translate(var(--ss-dx), var(--ss-dy)); }
  to { transform: translate(0, 0); }
}
@keyframes ss-dust {
  0% { opacity: 0.55; transform: translate(-50%, -50%) scale(0.4); }
  100% { opacity: 0; transform: translate(calc(-50% + var(--ss-sx)), calc(-50% + var(--ss-sy))) scale(1.4); }
}
@keyframes ss-board-flash {
  0% { opacity: 0; }
  12% { opacity: 0.55; }
  100% { opacity: 0; }
}
@keyframes ss-wreck-smoke {
  0% { opacity: 0; transform: translate(-50%, 0) scale(0.5); }
  25% { opacity: 0.55; }
  100% { opacity: 0; transform: translate(calc(-50% + var(--ss-sx)), -170%) scale(1.5); }
}
@keyframes ss-ember {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 0.95; }
}
@media (prefers-reduced-motion: reduce) {
  .ss-anim { animation: none !important; }
}
`;

function PieceGhost({
  piece,
  box,
  style,
  children,
}: {
  piece: SenkaiPiece;
  box: CellBox;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const { fill } = getPlayerTurnStyle(piece.owner);
  const src = `/games/senkai-senki/senkai-${piece.type}-token.png`;
  const s = Math.min(box.size * 0.92, 48);
  const rotate = piece.type === "command" ? 0 : FACING_DEG[piece.facing];
  return (
    <div
      className="absolute"
      style={{
        left: box.x - s / 2,
        top: box.y - s / 2,
        width: s,
        height: s,
        ...style,
      }}
    >
      <div
        className="h-full w-full"
        style={{
          backgroundColor: fill,
          WebkitMaskImage: `url(${src})`,
          maskImage: `url(${src})`,
          WebkitMaskSize: "contain",
          maskSize: "contain",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center",
          maskPosition: "center",
          transform: `rotate(${rotate}deg)`,
        }}
      />
      {children}
    </div>
  );
}

function Explosion({
  box,
  delay,
  scale,
  debris,
  tint,
}: {
  box: CellBox;
  delay: number;
  scale: number;
  debris: Debris[];
  tint: string;
}) {
  const core = box.size * 1.05 * scale;
  const smokes = scale > 1.2 ? 6 : 4;
  return (
    <>
      <span
        className="ss-anim absolute rounded-full"
        style={{
          left: box.x,
          top: box.y,
          width: core,
          height: core,
          background:
            "radial-gradient(circle, rgba(255,255,240,1) 0%, rgba(255,214,102,0.95) 22%, rgba(251,113,38,0.8) 45%, rgba(190,40,20,0.35) 65%, transparent 72%)",
          animation: `ss-boom ${scale > 1.2 ? 760 : 560}ms cubic-bezier(0.1, 0.7, 0.3, 1) ${delay}ms both`,
          mixBlendMode: "screen",
        }}
      />
      {[0, scale > 1.2 ? 140 : -1].filter((d) => d >= 0).map((d) => (
        <span
          key={d}
          className="ss-anim absolute rounded-full"
          style={{
            left: box.x,
            top: box.y,
            width: core,
            height: core,
            border: `2px solid ${d === 0 ? "rgba(255,230,170,0.9)" : tint}`,
            animation: `ss-ring ${scale > 1.2 ? 820 : 600}ms cubic-bezier(0.15, 0.6, 0.3, 1) ${delay + d}ms both`,
          }}
        />
      ))}
      {Array.from({ length: smokes }, (_, i) => {
        const sx = (i - (smokes - 1) / 2) * box.size * 0.18;
        const size = box.size * (0.45 + (i % 3) * 0.12) * scale;
        return (
          <span
            key={`s${i}`}
            className="ss-anim absolute rounded-full"
            style={{
              left: box.x + sx * 0.4,
              top: box.y,
              width: size,
              height: size,
              background: "radial-gradient(circle, rgba(70,70,80,0.75) 0%, rgba(40,40,48,0.4) 55%, transparent 72%)",
              ["--ss-sx" as string]: `${sx}px`,
              ["--ss-sy" as string]: `${box.size * (0.5 + (i % 2) * 0.25) * scale}px`,
              animation: `ss-smoke ${900 + i * 70}ms ease-out ${delay + 90 + i * 30}ms both`,
            }}
          />
        );
      })}
      {debris.map((p, i) => (
        <span
          key={`d${i}`}
          className="ss-anim absolute"
          style={{
            left: box.x,
            top: box.y,
            width: p.size,
            height: p.size * 0.7,
            borderRadius: 1,
            background: p.dark ? "#3f3f46" : i % 3 === 0 ? "#fde68a" : tint,
            boxShadow: p.dark ? undefined : "0 0 4px rgba(253,186,116,0.9)",
            ["--ss-px" as string]: `${p.dx}px`,
            ["--ss-py" as string]: `${p.dy}px`,
            ["--ss-pr" as string]: `${p.rot}deg`,
            animation: `ss-debris ${620 + (i % 4) * 90}ms cubic-bezier(0.15, 0.7, 0.4, 1) ${delay + p.delay}ms both`,
          }}
        />
      ))}
    </>
  );
}

/** 盤の上に重ねる演出（pointer-events なし・レイアウトに影響しない絶対配置） */
export function SenkaiFxOverlay({ fx }: { fx: SenkaiFx }) {
  const impact = impactDelay(fx);
  const from = fx.cells[fx.from];
  const to = fx.cells[fx.to];
  if (!from || !to) return null;
  const actorTint = getPlayerTurnStyle(fx.actor.owner).fill;

  let shot: ReactNode = null;
  if (fx.kind === "shoot") {
    const [vx, vy] = FACING_VEC[fx.actor.facing];
    const mx = from.x + vx * from.size * 0.46;
    const my = from.y + vy * from.size * 0.46;
    const flash = from.size * 0.75;
    shot = (
      <>
        <svg
          className="absolute inset-0"
          width={fx.board.w}
          height={fx.board.h}
          viewBox={`0 0 ${fx.board.w} ${fx.board.h}`}
          aria-hidden
        >
          <defs>
            <linearGradient
              id={`ss-tr-${fx.id}`}
              gradientUnits="userSpaceOnUse"
              x1={mx}
              y1={my}
              x2={to.x}
              y2={to.y}
            >
              <stop offset="0" stopColor="#fff7d6" stopOpacity="0.15" />
              <stop offset="1" stopColor="#ffd166" stopOpacity="1" />
            </linearGradient>
          </defs>
          <line
            className="ss-anim"
            x1={mx}
            y1={my}
            x2={to.x}
            y2={to.y}
            pathLength={1}
            strokeDasharray="1"
            stroke={`url(#ss-tr-${fx.id})`}
            strokeWidth={3}
            strokeLinecap="round"
            style={{
              filter: "drop-shadow(0 0 4px rgba(255,180,80,0.95))",
              animation: `ss-trace ${SHOT_TRAVEL_MS + 160}ms linear both`,
            }}
          />
        </svg>
        <span
          className="ss-anim absolute rounded-full"
          style={{
            left: mx,
            top: my,
            width: flash,
            height: flash,
            background:
              "radial-gradient(circle, #fffbe6 0%, #ffd166 30%, rgba(249,115,22,0.6) 55%, transparent 70%)",
            animation: "ss-flash 260ms ease-out both",
            mixBlendMode: "screen",
          }}
        />
        <span
          className="ss-anim absolute rounded-full"
          style={{
            left: mx - 4,
            top: my - 4,
            width: 8,
            height: 8,
            background: "#fffbe6",
            boxShadow: "0 0 10px 3px rgba(255,190,90,0.95)",
            ["--ss-bx" as string]: `${to.x - mx}px`,
            ["--ss-by" as string]: `${to.y - my}px`,
            animation: `ss-bullet ${SHOT_TRAVEL_MS}ms cubic-bezier(0.4, 0, 1, 1) both`,
          }}
        />
      </>
    );
  }

  let dust: ReactNode = null;
  if (fx.kind === "move" || fx.kind === "ram") {
    const vx = Math.sign(to.x - from.x);
    const vy = Math.sign(to.y - from.y);
    dust = [0, 1, 2].map((i) => (
      <span
        key={`dust${i}`}
        className="ss-anim absolute rounded-full"
        style={{
          left: from.x + (i - 1) * from.size * 0.18,
          top: from.y + (i - 1) * from.size * 0.08,
          width: from.size * 0.42,
          height: from.size * 0.42,
          background: "radial-gradient(circle, rgba(148,163,184,0.5) 0%, transparent 70%)",
          ["--ss-sx" as string]: `${-vx * from.size * 0.3 + (i - 1) * 6}px`,
          ["--ss-sy" as string]: `${-vy * from.size * 0.3 - 4}px`,
          animation: `ss-dust 520ms ease-out ${i * 45}ms both`,
        }}
      />
    ));
  }

  let turn: ReactNode = null;
  if (fx.kind === "rotate") {
    const s = from.size * 0.95;
    const d = (fx.actor.facing - fx.fromFacing + 4) % 4;
    turn = (
      <span
        className="ss-anim absolute rounded-full"
        style={{
          left: from.x - s / 2,
          top: from.y - s / 2,
          width: s,
          height: s,
          background: `conic-gradient(from 0deg, transparent 0deg, ${actorTint} 60deg, transparent 120deg)`,
          WebkitMaskImage: "radial-gradient(circle, transparent 58%, #000 60%, #000 68%, transparent 70%)",
          maskImage: "radial-gradient(circle, transparent 58%, #000 60%, #000 68%, transparent 70%)",
          ["--ss-spin" as string]: `${d === 3 ? -270 : 270}deg`,
          animation: "ss-turn-glow 480ms ease-out both",
        }}
      />
    );
  }

  const ghosts = fx.victims.map((v) => {
    const box = fx.cells[v.cell];
    if (!box) return null;
    return (
      <PieceGhost
        key={`g${v.piece.id}`}
        piece={v.piece}
        box={box}
        style={{ animation: `ss-ghost 480ms ease-out ${impact}ms both` }}
      />
    );
  });

  // 体当たりで消える特攻車：元のマスから相手のマスへ突っ込み、そこで一緒に爆ぜる
  const kamikaze =
    fx.kind === "ram" && fx.actorDies ? (
      <PieceGhost
        piece={fx.actor}
        box={to}
        style={{
          ["--ss-dx" as string]: `${from.x - to.x}px`,
          ["--ss-dy" as string]: `${from.y - to.y}px`,
          animation: `ss-ghost-slide ${SLIDE_MS}ms cubic-bezier(0.5, 0, 0.9, 0.6) both, ss-ghost 420ms ease-out ${impact}ms both`,
          zIndex: 2,
        }}
      />
    ) : null;

  const victimTint =
    fx.victims[0] !== undefined ? getPlayerTurnStyle(fx.victims[0].piece.owner).fill : actorTint;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-30 overflow-visible motion-reduce:hidden"
      aria-hidden
    >
      {dust}
      {turn}
      {ghosts}
      {kamikaze}
      {shot}
      {fx.victims.length > 0 ? (
        <Explosion
          box={to}
          delay={impact}
          scale={fx.finale ? 1.75 : 1}
          debris={fx.debris}
          tint={victimTint}
        />
      ) : null}
      {fx.finale ? (
        <span
          className="ss-anim absolute inset-0 rounded-2xl"
          style={{
            background: `radial-gradient(circle at ${to.x}px ${to.y}px, rgba(255,236,200,0.85), rgba(251,146,60,0.35) 35%, transparent 70%)`,
            animation: `ss-board-flash 700ms ease-out ${impact}ms both`,
            mixBlendMode: "screen",
          }}
        />
      ) : null}
    </div>
  );
}

/** 撃破された指揮車の跡（焦げ跡・残り火・立ちのぼる煙）。決着後もマスに残す */
export function CommandWreck() {
  return (
    <span className="pointer-events-none absolute inset-0 z-0 overflow-visible" aria-hidden>
      <span
        className="absolute inset-[8%] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(10,10,12,0.9) 0%, rgba(30,20,15,0.75) 40%, rgba(60,30,15,0.25) 62%, transparent 72%)",
        }}
      />
      <span
        className="ss-anim absolute inset-[28%] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(255,170,60,0.85) 0%, rgba(220,70,20,0.5) 45%, transparent 72%)",
          animation: "ss-ember 1.6s ease-in-out infinite",
          mixBlendMode: "screen",
        }}
      />
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="ss-anim absolute left-1/2 top-[30%] h-[46%] w-[46%] rounded-full"
          style={{
            background: "radial-gradient(circle, rgba(120,120,130,0.55) 0%, transparent 70%)",
            ["--ss-sx" as string]: `${(i - 1) * 5}px`,
            animation: `ss-wreck-smoke 2.6s ease-out ${i * 0.85}s infinite`,
            opacity: 0,
          }}
        />
      ))}
    </span>
  );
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

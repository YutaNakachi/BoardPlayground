"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { NebulaPiecePreview } from "@/components/play/shared/NebulaPiecePreview";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  NEBULA_CORE,
  NEBULA_PIECES,
  NEBULA_SIZE,
  nebulaNeighbors4,
  nebulaNeighbors8,
  nebulaRowCol,
  type NebulaState,
} from "@/lib/play/nebula-link";

/**
 * ネビュラ・リンクの演出。前後の盤面の差（新しく埋まったマス・決着）から組み立てるので、
 * オンラインの相手の手でも同じ演出が出る。ゲームロジックには触れない。
 */

export type NebulaCellFx = { kind: "snap" | "link" | "group" | "region"; delay: number };

export type NebulaFx = {
  id: number;
  owner: number;
  color: string;
  cells: Map<number, NebulaCellFx>;
  /** 置いた形の中心（盤の行・列） */
  center: { row: number; col: number } | null;
  finale: { winner: number; color: string } | null;
  /** 演出の長さ（片付けるまで） */
  durationMs: number;
};

const SNAP_STAGGER = 45;
const LINK_STEP = 38;
const LINK_MAX_DEPTH = 16;

function bfsDepths(
  starts: number[],
  canEnter: (index: number) => boolean,
  neighbors: (index: number) => number[],
  maxDepth: number
): Map<number, number> {
  const depth = new Map<number, number>();
  let frontier = starts;
  for (const s of starts) depth.set(s, 0);
  for (let d = 1; d <= maxDepth && frontier.length; d++) {
    const next: number[] = [];
    for (const cur of frontier) {
      for (const n of neighbors(cur)) {
        if (depth.has(n) || !canEnter(n)) continue;
        depth.set(n, d);
        next.push(n);
      }
    }
    frontier = next;
  }
  return depth;
}

export function deriveNebulaFx(id: number, prev: NebulaState, next: NebulaState): NebulaFx | null {
  if (prev.playerCount !== next.playerCount) return null;
  const placed: number[] = [];
  for (let i = 0; i < next.board.length; i++) {
    if (prev.board[i] === null && next.board[i] !== null) placed.push(i);
    // 盤が巻き戻った（新しい対局など）ときは演出しない
    if (prev.board[i] !== null && next.board[i] === null) return null;
  }
  if (placed.length === 0 || placed.length > 6) return null;
  const owner = next.board[placed[0]]!;
  const color = getPlayerTurnStyle(owner).fill;
  const cells = new Map<number, NebulaCellFx>();

  // 置いたマス：端から順にはまって光る
  const ordered = [...placed].sort((a, b) => a - b);
  ordered.forEach((idx, i) => cells.set(idx, { kind: "snap", delay: i * SNAP_STAGGER }));
  const snapEnd = ordered.length * SNAP_STAGGER + 160;

  // つながったグループ：置いたマスから8方向にリンクの光が伝わる
  const groupDepth = bfsDepths(
    placed,
    (n) => next.board[n] === owner,
    nebulaNeighbors8,
    LINK_MAX_DEPTH
  );
  for (const [idx, d] of groupDepth) {
    if (d === 0) continue;
    cells.set(idx, { kind: "link", delay: snapEnd + (d - 1) * LINK_STEP });
  }

  let sr = 0;
  let sc = 0;
  for (const idx of placed) {
    const { row, col } = nebulaRowCol(idx);
    sr += row;
    sc += col;
  }
  const center = { row: sr / placed.length, col: sc / placed.length };

  let finale: NebulaFx["finale"] = null;
  let durationMs = snapEnd + LINK_MAX_DEPTH * LINK_STEP + 700;
  const winner = next.gameOver && !next.isDraw ? next.winners[0] : undefined;
  if (!prev.gameOver && winner !== undefined) {
    const wColor = getPlayerTurnStyle(winner).fill;
    finale = { winner, color: wColor };
    const start = snapEnd + 260;
    // 閉じ込めた領域：星核から上下左右に広がる波
    const region = bfsDepths(
      [NEBULA_CORE],
      (n) => next.board[n] !== winner,
      nebulaNeighbors4,
      NEBULA_SIZE * 2
    );
    let maxD = 0;
    for (const [idx, d] of region) {
      if (idx === NEBULA_CORE) continue;
      maxD = Math.max(maxD, d);
      if (!cells.has(idx)) cells.set(idx, { kind: "region", delay: start + d * 28 });
    }
    // 勝者のブロック：星核から近い順に輝く
    for (let i = 0; i < next.board.length; i++) {
      if (next.board[i] !== winner || cells.get(i)?.kind === "snap") continue;
      const { row, col } = nebulaRowCol(i);
      const c = nebulaRowCol(NEBULA_CORE);
      const d = Math.max(Math.abs(row - c.row), Math.abs(col - c.col));
      cells.set(i, { kind: "group", delay: start + 120 + d * 40 });
    }
    durationMs = start + Math.max(maxD * 28, 12 * 40) + 1400;
  }

  return { id, owner, color, cells, center, finale, durationMs };
}

/** 前の state と比べて演出を出す（描画と同じフレームで判定する） */
export function useNebulaFx(game: NebulaState | null, enabled: boolean): NebulaFx | null {
  const [prev, setPrev] = useState<NebulaState | null>(game);
  const [fx, setFx] = useState<NebulaFx | null>(null);
  const [seq, setSeq] = useState(0);
  if (game !== prev) {
    setPrev(game);
    if (!game) {
      if (fx) setFx(null);
    } else if (enabled && prev) {
      const ev = deriveNebulaFx(seq + 1, prev, game);
      if (ev) {
        setSeq(seq + 1);
        setFx(ev);
      } else if (game.board.every((c) => c === null)) {
        setFx(null);
      }
    }
  }
  useEffect(() => {
    if (!fx) return;
    const t = window.setTimeout(
      () => setFx((cur) => (cur?.id === fx.id ? null : cur)),
      fx.durationMs
    );
    return () => window.clearTimeout(t);
  }, [fx]);
  return fx;
}

export function nebulaCellFxStyle(fx: NebulaCellFx, color: string): CSSProperties {
  switch (fx.kind) {
    case "snap":
      return {
        ["--nl-c" as string]: color,
        animation: `nl-snap 520ms cubic-bezier(0.2, 0.9, 0.3, 1) ${fx.delay}ms both`,
      };
    case "link":
      return {
        ["--nl-c" as string]: color,
        animation: `nl-link 620ms ease-out ${fx.delay}ms both`,
      };
    case "group":
      return {
        ["--nl-c" as string]: color,
        animation: `nl-group 900ms ease-out ${fx.delay}ms both`,
      };
    case "region":
      return {
        ["--nl-c" as string]: color,
        animation: `nl-region 1100ms ease-out ${fx.delay}ms both`,
      };
  }
}

export const NEBULA_FX_CSS = `
@keyframes nl-snap {
  0% { opacity: 1; transform: scale(1.9); background: #fff; box-shadow: 0 0 0 0 transparent; }
  35% { opacity: 1; transform: scale(0.92); background: rgba(255,255,255,0.85); box-shadow: 0 0 10px 3px var(--nl-c); }
  60% { transform: scale(1.06); background: rgba(255,255,255,0.35); }
  100% { opacity: 0; transform: scale(1); background: rgba(255,255,255,0); box-shadow: 0 0 6px 1px var(--nl-c); }
}
@keyframes nl-link {
  0% { opacity: 0; }
  25% { opacity: 1; background: rgba(255,255,255,0.55); box-shadow: 0 0 8px 2px var(--nl-c); }
  100% { opacity: 0; background: rgba(255,255,255,0); box-shadow: 0 0 0 0 transparent; }
}
@keyframes nl-group {
  0% { opacity: 0; }
  30% { opacity: 1; background: rgba(255,255,255,0.7); box-shadow: 0 0 12px 3px var(--nl-c); }
  100% { opacity: 0.35; background: rgba(255,255,255,0.08); box-shadow: 0 0 6px 1px var(--nl-c); }
}
@keyframes nl-region {
  0% { opacity: 0; background: var(--nl-c); }
  25% { opacity: 0.55; background: var(--nl-c); }
  100% { opacity: 0.12; background: var(--nl-c); }
}
@keyframes nl-burst {
  0% { opacity: 0.95; transform: translate(-50%, -50%) scale(0.2); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
}
@keyframes nl-core {
  0%, 100% { transform: translate(-50%, -50%) scale(0.9); opacity: 0.75; }
  50% { transform: translate(-50%, -50%) scale(1.25); opacity: 1; }
}
@keyframes nl-core-wave {
  0% { opacity: 0.9; transform: translate(-50%, -50%) scale(0.05); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1); }
}
@keyframes nl-slot {
  0% { transform: translateY(-3px); filter: brightness(1.6) blur(0.6px); }
  50% { transform: translateY(2px); filter: brightness(1) blur(0.6px); }
  100% { transform: translateY(-3px); filter: brightness(1.6) blur(0.6px); }
}
@keyframes nl-reveal {
  0% { opacity: 0; transform: scale(0.4) rotate(-12deg); filter: brightness(2.4); }
  60% { opacity: 1; transform: scale(1.12) rotate(3deg); filter: brightness(1.4); }
  100% { opacity: 1; transform: scale(1) rotate(0); filter: brightness(1); }
}
.nl-reveal { animation: nl-reveal 420ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
.nl-slot { animation: nl-slot 260ms ease-in-out infinite; }
.nl-core-glow { animation: nl-core 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .nl-fx, .nl-burst, .nl-core-wave { display: none; }
  .nl-reveal, .nl-slot, .nl-core-glow { animation: none !important; }
}
`;

/** 盤（グリッド）の上に重ねる演出：置いた形の光の輪・星核の閉じ込め */
export function NebulaBoardOverlay({ fx }: { fx: NebulaFx }) {
  const pctOf = (v: number) => `${((v + 0.5) / NEBULA_SIZE) * 100}%`;
  const core = nebulaRowCol(NEBULA_CORE);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-visible" aria-hidden>
      {fx.center ? (
        <span
          className="nl-burst absolute aspect-square rounded-full"
          style={{
            left: pctOf(fx.center.col),
            top: pctOf(fx.center.row),
            width: "34%",
            border: `2px solid ${fx.color}`,
            boxShadow: `0 0 14px ${fx.color}, inset 0 0 10px ${fx.color}`,
            animation: "nl-burst 560ms cubic-bezier(0.15, 0.6, 0.3, 1) 60ms both",
          }}
        />
      ) : null}
      {fx.finale
        ? [0, 280, 560].map((d) => (
            <span
              key={d}
              className="nl-core-wave absolute aspect-square rounded-full"
              style={{
                left: pctOf(core.col),
                top: pctOf(core.row),
                width: "150%",
                border: `3px solid ${fx.finale!.color}`,
                boxShadow: `0 0 18px ${fx.finale!.color}`,
                animation: `nl-core-wave 1500ms cubic-bezier(0.2, 0.6, 0.3, 1) ${380 + d}ms both`,
              }}
            />
          ))
        : null}
    </div>
  );
}

/** 星核：決着後は勝者の色で脈打つ */
export function NebulaCoreGlow({ color }: { color: string }) {
  return (
    <span
      className="nl-core-glow pointer-events-none absolute left-1/2 top-1/2 z-10 aspect-square w-[320%] rounded-full"
      style={{
        background: `radial-gradient(circle, rgba(255,251,220,0.95) 0%, ${color} 22%, transparent 62%)`,
        mixBlendMode: "screen",
        transform: "translate(-50%, -50%)",
      }}
      aria-hidden
    />
  );
}

const REEL_IDS = NEBULA_PIECES.filter((p) => p.roulette).map((p) => p.id);

/** ルーレットを回している間、3つの枠で形がめまぐるしく入れ替わる */
export function NebulaRouletteReel({
  playerIndex,
  slotClassName,
}: {
  playerIndex: number;
  slotClassName: string;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setTick((v) => v + 1), 75);
    return () => window.clearInterval(t);
  }, []);
  return (
    <>
      {[0, 1, 2].map((slot) => (
        <span key={slot} className={slotClassName} aria-hidden>
          <span className="nl-slot block" style={{ animationDelay: `${slot * -80}ms` }}>
            <NebulaPiecePreview
              pieceId={REEL_IDS[(tick * 3 + slot * 4) % REEL_IDS.length]}
              playerIndex={playerIndex}
            />
          </span>
        </span>
      ))}
    </>
  );
}

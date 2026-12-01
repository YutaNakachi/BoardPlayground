"use client";

import { useEffect, useState } from "react";
import { SIZE, type Cell, type Player } from "@/lib/play/five-forms";

const SLIDE_MS = 200;
const BURST_MS = 380;

type FiveFormsFx = {
  id: number;
  player: Player;
  from: number;
  to: number;
  captured: boolean;
  slideMs: number;
};

export type FiveFormsFinale = { id: number; winner: Player };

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

function cellKey(cell: Cell): string | null {
  return cell ? `${cell.player}-${cell.kind}` : null;
}

function diffBoards(prev: readonly Cell[], next: readonly Cell[]): Omit<FiveFormsFx, "id"> | null {
  if (prev.length !== next.length) return null;
  const vacated: number[] = [];
  const filled: number[] = [];
  for (let i = 0; i < next.length; i++) {
    if (cellKey(prev[i] ?? null) === cellKey(next[i] ?? null)) continue;
    if (prev[i] && !next[i]) vacated.push(i);
    else if (!prev[i] && next[i]) filled.push(i);
    else if (prev[i] && next[i]) {
      vacated.push(i);
      filled.push(i);
    } else return null;
  }
  if (filled.length !== 1) return null;
  const to = filled[0]!;
  const moved = next[to]!;
  const from = vacated.find((index) => {
    const before = prev[index];
    return before?.player === moved.player && before.kind === moved.kind;
  });
  if (from == null) return null;
  return {
    player: moved.player,
    from,
    to,
    captured: Boolean(prev[to]),
    slideMs: SLIDE_MS,
  };
}

export function useFiveFormsFx(board: readonly Cell[], winner: Player | null) {
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const [prevWinner, setPrevWinner] = useState(winner);
  const [fx, setFx] = useState<FiveFormsFx | null>(null);
  const [finale, setFinale] = useState<FiveFormsFinale | null>(null);

  if (prevBoard !== board) {
    setPrevBoard(board);
    const next = reduced ? null : diffBoards(prevBoard, board);
    if (next) setFx({ ...next, id: (fx?.id ?? 0) + 1 });
    else if (prevBoard.some((cell, i) => cellKey(cell) !== cellKey(board[i] ?? null))) setFx(null);
  }
  if (prevWinner !== winner) {
    setPrevWinner(winner);
    if (winner !== null && !reduced) setFinale({ id: (finale?.id ?? 0) + 1, winner });
    else setFinale(null);
  }

  const fxId = fx?.id;
  const fxTotal = fx ? fx.slideMs + (fx.captured ? BURST_MS : 240) : 0;
  useEffect(() => {
    if (fxId == null) return;
    const timer = window.setTimeout(() => setFx((cur) => (cur?.id === fxId ? null : cur)), fxTotal);
    return () => window.clearTimeout(timer);
  }, [fxId, fxTotal]);

  const finaleId = finale?.id;
  useEffect(() => {
    if (finaleId == null) return;
    const timer = window.setTimeout(() => setFinale((cur) => (cur?.id === finaleId ? null : cur)), 1200);
    return () => window.clearTimeout(timer);
  }, [finaleId]);

  return { fx, finale };
}

export function isFiveFormsFxTarget(fx: FiveFormsFx | null, index: number): boolean {
  return Boolean(fx && (fx.from === index || fx.to === index));
}

export function FiveFormsFxLayer({
  fx,
  finale,
}: {
  fx: FiveFormsFx | null;
  finale: FiveFormsFinale | null;
}) {
  if (!fx && !finale) return null;
  const toRow = fx ? Math.floor(fx.to / SIZE) : 0;
  const toCol = fx ? fx.to % SIZE : 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
      {fx ? (
        <span
          key={`land-${fx.id}`}
          className="absolute block size-[28%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-200/55 animate-ping motion-reduce:animate-none"
          style={{
            left: `${((toCol + 0.5) / SIZE) * 100}%`,
            top: `${((toRow + 0.5) / SIZE) * 100}%`,
            animationDuration: `${fx.slideMs + 120}ms`,
          }}
        />
      ) : null}
      {fx?.captured ? (
        <span
          key={`cap-${fx.id}`}
          className="absolute size-[34%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-400/45 animate-ping motion-reduce:animate-none"
          style={{
            left: `${((toCol + 0.5) / SIZE) * 100}%`,
            top: `${((toRow + 0.5) / SIZE) * 100}%`,
            animationDuration: `${BURST_MS}ms`,
          }}
        />
      ) : null}
      {finale ? (
        <span
          key={`win-${finale.id}`}
          className="absolute inset-0 bg-gradient-to-br from-amber-200/25 via-transparent to-accent/30 animate-pulse motion-reduce:animate-none"
        />
      ) : null}
    </div>
  );
}

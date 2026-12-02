"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { FiveFormsPiece } from "@/components/play/five-forms/FiveFormsPiece";
import { FormCardView } from "@/components/play/five-forms/FormCardView";
import {
  SIZE,
  type Cell,
  type FormCardId,
  type FiveFormsResult,
  type Player,
} from "@/lib/play/five-forms";

const SLIDE_MS = 220;
const BURST_MS = 480;
const CARD_SWAP_MS = 400;

type FiveFormsFx = {
  id: number;
  player: Player;
  kind: NonNullable<Cell>["kind"];
  from: number;
  to: number;
  captured: NonNullable<Cell> | null;
  slideMs: number;
};

export type FiveFormsFinale = {
  id: number;
  winner: Player;
  reason: "capture" | "temple";
  at: number;
  delayMs: number;
};

export type FiveFormsCardSwap = {
  id: number;
  player: Player;
  cardIndex: 0 | 1;
  usedId: FormCardId;
  gainedId: FormCardId;
  handRect: DOMRect;
  sharedRect: DOMRect;
};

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

function rowCol(index: number) {
  return { row: Math.floor(index / SIZE), col: index % SIZE };
}

function cellStyle(index: number): CSSProperties {
  const { row, col } = rowCol(index);
  return {
    left: `${(col * 100) / SIZE}%`,
    top: `${(row * 100) / SIZE}%`,
    width: `${100 / SIZE}%`,
    height: `${100 / SIZE}%`,
  };
}

function diffBoards(prev: readonly Cell[], next: readonly Cell[]): Omit<FiveFormsFx, "id"> | null {
  if (prev.length !== next.length) return null;
  const vacated: number[] = [];
  const filled: number[] = [];
  const changed: number[] = [];
  for (let i = 0; i < next.length; i++) {
    if (cellKey(prev[i] ?? null) === cellKey(next[i] ?? null)) continue;
    if (prev[i] && !next[i]) vacated.push(i);
    else if (!prev[i] && next[i]) filled.push(i);
    else if (prev[i] && next[i]) changed.push(i);
    else return null;
  }
  if (filled.length === 0 && changed.length === 1 && vacated.length === 1) {
    const to = changed[0]!;
    const from = vacated[0]!;
    const moved = next[to]!;
    const before = prev[from];
    if (!before || before.player !== moved.player || before.kind !== moved.kind) return null;
    return {
      player: moved.player,
      kind: moved.kind,
      from,
      to,
      captured: prev[to] ?? null,
      slideMs: SLIDE_MS,
    };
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
    kind: moved.kind,
    from,
    to,
    captured: null,
    slideMs: SLIDE_MS,
  };
}

type Hands = readonly [readonly FormCardId[], readonly FormCardId[]];

function diffCardSwap(
  prevHands: Hands,
  prevShared: FormCardId,
  nextHands: Hands,
  nextShared: FormCardId
): Omit<FiveFormsCardSwap, "id" | "handRect" | "sharedRect"> | null {
  if (prevShared === nextShared) return null;
  for (const player of [0, 1] as const) {
    for (const cardIndex of [0, 1] as const) {
      if (
        prevHands[player][cardIndex] === nextShared &&
        nextHands[player][cardIndex] === prevShared
      ) {
        return {
          player,
          cardIndex,
          usedId: nextShared,
          gainedId: nextHands[player][cardIndex]!,
        };
      }
    }
  }
  return null;
}

export type FiveFormsSlotRefs = {
  hand: (player: Player, index: 0 | 1) => HTMLElement | null;
  shared: () => HTMLElement | null;
};

export function useFiveFormsFx(
  board: readonly Cell[],
  hands: Hands,
  shared: FormCardId,
  result: FiveFormsResult | null,
  slots: FiveFormsSlotRefs
) {
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const [prevHands, setPrevHands] = useState(hands);
  const [prevShared, setPrevShared] = useState(shared);
  const [prevResult, setPrevResult] = useState(result);
  const [fx, setFx] = useState<FiveFormsFx | null>(null);
  const [finale, setFinale] = useState<FiveFormsFinale | null>(null);
  const [cardSwap, setCardSwap] = useState<FiveFormsCardSwap | null>(null);

  let latestFx = fx;

  if (prevBoard !== board) {
    setPrevBoard(board);
    const next = reduced ? null : diffBoards(prevBoard, board);
    if (next) {
      latestFx = { ...next, id: (fx?.id ?? 0) + 1 };
      setFx(latestFx);
    } else if (prevBoard.some((cell, i) => cellKey(cell) !== cellKey(board[i] ?? null))) {
      latestFx = null;
      setFx(null);
    }
  }

  if (prevHands !== hands || prevShared !== shared) {
    const swap = reduced ? null : diffCardSwap(prevHands, prevShared, hands, shared);
    const handEl = swap ? slots.hand(swap.player, swap.cardIndex) : null;
    const sharedEl = slots.shared();
    setPrevHands(hands);
    setPrevShared(shared);
    if (swap && handEl && sharedEl) {
      setCardSwap({
        ...swap,
        id: (cardSwap?.id ?? 0) + 1,
        handRect: handEl.getBoundingClientRect(),
        sharedRect: sharedEl.getBoundingClientRect(),
      });
    } else {
      setCardSwap(null);
    }
  }

  if (prevResult !== result) {
    setPrevResult(result);
    if (
      result &&
      result.winner !== null &&
      (result.reason === "capture" || result.reason === "temple") &&
      !reduced
    ) {
      setFinale({
        id: (finale?.id ?? 0) + 1,
        winner: result.winner,
        reason: result.reason,
        at:
          latestFx?.to ??
          board.findIndex((cell) => cell?.player === result.winner && cell.kind === "master"),
        delayMs: latestFx?.slideMs ?? SLIDE_MS,
      });
    } else {
      setFinale(null);
    }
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
    const timer = window.setTimeout(() => setFinale((cur) => (cur?.id === finaleId ? null : cur)), 2000);
    return () => window.clearTimeout(timer);
  }, [finaleId]);

  const swapId = cardSwap?.id;
  useEffect(() => {
    if (swapId == null) return;
    const timer = window.setTimeout(
      () => setCardSwap((cur) => (cur?.id === swapId ? null : cur)),
      CARD_SWAP_MS
    );
    return () => window.clearTimeout(timer);
  }, [swapId]);

  return { fx, finale, cardSwap, cardSwapMs: CARD_SWAP_MS };
}

export function isFiveFormsFxTarget(fx: FiveFormsFx | null, index: number): boolean {
  return Boolean(fx && (fx.from === index || fx.to === index));
}

function GhostPiece({
  player,
  kind,
  className = "",
  style,
}: {
  player: Player;
  kind: NonNullable<Cell>["kind"];
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span className={`absolute inset-0 grid place-items-center ${className}`} style={style}>
      <FiveFormsPiece player={player} kind={kind} />
    </span>
  );
}

function flyingStyle(from: DOMRect, to: DOMRect): CSSProperties {
  return {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    zIndex: 60,
    ["--ff-dx" as string]: `${to.left - from.left}px`,
    ["--ff-dy" as string]: `${to.top - from.top}px`,
    ["--ff-sx" as string]: String(to.width / Math.max(1, from.width)),
    ["--ff-sy" as string]: String(to.height / Math.max(1, from.height)),
  };
}

export function FiveFormsCardSwapLayer({
  swap,
  boardFlipped,
}: {
  swap: FiveFormsCardSwap | null;
  boardFlipped: boolean;
}) {
  if (!swap) return null;
  return (
    <div className="ff-fx pointer-events-none fixed inset-0 z-50" aria-hidden>
      <style>{FIVE_FORMS_FX_CSS}</style>
      <span className="ff-card-fly" style={flyingStyle(swap.handRect, swap.sharedRect)}>
        <FormCardView cardId={swap.usedId} player={swap.player} boardFlipped={boardFlipped} className="!h-full !w-full" />
      </span>
      <span className="ff-card-fly" style={flyingStyle(swap.sharedRect, swap.handRect)}>
        <FormCardView cardId={swap.gainedId} player={swap.player} boardFlipped={boardFlipped} className="!h-full !w-full" />
      </span>
    </div>
  );
}

export function FiveFormsFxLayer({
  fx,
  finale,
}: {
  fx: FiveFormsFx | null;
  finale: FiveFormsFinale | null;
}) {
  if (!fx && !finale) return null;
  const from = fx ? rowCol(fx.from) : { row: 0, col: 0 };
  const to = fx ? rowCol(fx.to) : { row: 0, col: 0 };

  return (
    <div className="ff-fx pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
      <style>{FIVE_FORMS_FX_CSS}</style>

      {fx ? (
        <>
          {fx.captured ? (
            <span className="absolute" style={cellStyle(fx.to)}>
              <GhostPiece
                player={fx.captured.player}
                kind={fx.captured.kind}
                className="ff-burst"
                style={{ animationDelay: `${fx.slideMs}ms` }}
              />
              <span
                className="ff-burst-flash absolute inset-[8%] rounded-full"
                style={{ animationDelay: `${fx.slideMs}ms` }}
              />
            </span>
          ) : null}
          <span className="absolute" style={cellStyle(fx.to)}>
            <span
              className="ff-ripple absolute inset-[10%] rounded-full"
              style={{ animationDelay: `${fx.slideMs - 20}ms` }}
            />
          </span>
          <span
            key={`slide-${fx.id}`}
            className="ff-slide absolute"
            style={
              {
                ...cellStyle(fx.to),
                "--dx": `${(from.col - to.col) * 100}%`,
                "--dy": `${(from.row - to.row) * 100}%`,
                animationDuration: `${fx.slideMs}ms`,
              } as CSSProperties
            }
          >
            <GhostPiece
              player={fx.player}
              kind={fx.kind}
              className="ff-lift"
              style={{ animationDuration: `${fx.slideMs}ms` }}
            />
          </span>
        </>
      ) : null}

      {finale?.reason === "capture" ? (
        <span key={`cap-fin-${finale.id}`} className="absolute" style={cellStyle(finale.at)}>
          <span
            className="ff-burst-flash absolute inset-[-10%] rounded-full"
            style={{ animationDelay: `${finale.delayMs}ms` }}
          />
          <span
            className="ff-shock absolute inset-[-30%] rounded-full"
            style={{ animationDelay: `${finale.delayMs + 40}ms` }}
          />
        </span>
      ) : null}

      {finale?.reason === "temple" ? (
        <span key={`temple-${finale.id}`} className="absolute" style={cellStyle(finale.at)}>
          <span className="ff-beam absolute left-1/2 top-1/2" style={{ animationDelay: `${finale.delayMs}ms` }} />
          <span
            className="ff-rays absolute inset-[-120%] rounded-full"
            style={{ animationDelay: `${finale.delayMs + 80}ms` }}
          />
          <span className="ff-halo absolute inset-[-10%] rounded-full" style={{ animationDelay: `${finale.delayMs}ms` }} />
        </span>
      ) : null}
    </div>
  );
}

/** 門マスの朱色・鳥居の簡略印 */
export function TempleMark() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center opacity-55">
      <svg viewBox="0 0 24 24" className="h-[55%] w-[55%] text-[#e85d3a]" fill="currentColor">
        <rect x="3" y="4" width="18" height="2.2" rx="0.4" />
        <rect x="4.5" y="7" width="15" height="1.6" rx="0.3" />
        <rect x="5.5" y="8.5" width="2" height="11" rx="0.3" />
        <rect x="16.5" y="8.5" width="2" height="11" rx="0.3" />
      </svg>
    </span>
  );
}

const FIVE_FORMS_FX_CSS = `
.ff-slide {
  z-index: 3;
  animation-name: ff-slide;
  animation-timing-function: cubic-bezier(0.25, 0.8, 0.3, 1);
  animation-fill-mode: both;
}
@keyframes ff-slide {
  from { transform: translate(var(--dx), var(--dy)); }
  to { transform: translate(0, 0); }
}
.ff-lift { animation-name: ff-lift; animation-fill-mode: both; animation-timing-function: ease-out; }
@keyframes ff-lift {
  0% { transform: scale(1.12); filter: drop-shadow(0 8px 10px rgba(0,0,0,0.45)); }
  100% { transform: scale(1); filter: drop-shadow(0 2px 3px rgba(0,0,0,0.25)); }
}
.ff-ripple {
  opacity: 0;
  border: 2px solid rgba(255, 244, 214, 0.9);
  animation: ff-ripple 380ms ease-out forwards;
  pointer-events: none;
}
@keyframes ff-ripple {
  0% { opacity: 0.95; transform: scale(0.7); }
  100% { opacity: 0; transform: scale(1.5); }
}
.ff-burst { animation: ff-burst ${BURST_MS}ms cubic-bezier(0.4, 0, 0.6, 1) both; }
@keyframes ff-burst {
  0% { transform: scale(1) rotate(0deg); opacity: 1; filter: brightness(1); }
  25% { transform: scale(1.2) rotate(-8deg); opacity: 1; filter: brightness(1.6); }
  55% { transform: scale(0.9) rotate(12deg) translate(8%, -18%); opacity: 0.85; }
  100% { transform: scale(0.2) rotate(28deg) translate(35%, -55%); opacity: 0; filter: brightness(2); }
}
.ff-burst-flash {
  opacity: 0;
  box-shadow: 0 0 0 3px rgba(251,113,133,0.95), 0 0 22px 8px rgba(244,63,94,0.55);
  animation: ff-burst-flash ${BURST_MS}ms ease-out both;
}
@keyframes ff-burst-flash {
  0% { opacity: 0; transform: scale(0.6); }
  30% { opacity: 1; transform: scale(1.1); }
  100% { opacity: 0; transform: scale(1.6); }
}
.ff-shock {
  opacity: 0;
  border: 2px solid rgba(251,113,133,0.85);
  animation: ff-shock 700ms ease-out both;
}
@keyframes ff-shock {
  0% { opacity: 0.9; transform: scale(0.4); }
  100% { opacity: 0; transform: scale(1.8); }
}
.ff-beam {
  width: 58%;
  height: 900%;
  margin: -450% 0 0 -29%;
  opacity: 0;
  background: linear-gradient(to bottom, rgba(253,230,138,0) 0%, rgba(253,230,138,0.9) 50%, rgba(253,230,138,0) 100%);
  filter: blur(2px);
  animation: ff-beam 1900ms ease-out both;
}
@keyframes ff-beam {
  0% { opacity: 0; transform: scaleX(0.2); }
  25% { opacity: 1; transform: scaleX(1.45); }
  100% { opacity: 0; transform: scaleX(0.7); }
}
.ff-rays {
  opacity: 0;
  background: repeating-conic-gradient(from 0deg, rgba(253,230,138,0.55) 0deg 8deg, transparent 8deg 30deg);
  -webkit-mask-image: radial-gradient(circle, black 0%, black 30%, transparent 70%);
  mask-image: radial-gradient(circle, black 0%, black 30%, transparent 70%);
  animation: ff-rays 1800ms ease-out both;
}
@keyframes ff-rays {
  0% { opacity: 0; transform: scale(0.3) rotate(0deg); }
  30% { opacity: 1; transform: scale(1) rotate(20deg); }
  100% { opacity: 0; transform: scale(1.25) rotate(50deg); }
}
.ff-halo {
  opacity: 0;
  box-shadow: 0 0 0 3px rgba(253,230,138,0.95), 0 0 26px 8px rgba(251,191,36,0.7);
  animation: ff-halo 1200ms ease-out 2 both;
}
@keyframes ff-halo {
  0% { opacity: 0; transform: scale(0.6); }
  30% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 0; transform: scale(1.5); }
}
.ff-card-fly {
  animation: ff-card-fly ${CARD_SWAP_MS}ms cubic-bezier(0.25, 0.8, 0.25, 1) both;
  transform-origin: top left;
}
@keyframes ff-card-fly {
  0% { transform: translate(0, 0) scale(1); opacity: 1; }
  55% { opacity: 1; }
  100% { transform: translate(var(--ff-dx), var(--ff-dy)) scale(var(--ff-sx), var(--ff-sy)); opacity: 0.92; }
}
@media (prefers-reduced-motion: reduce) {
  .ff-fx { display: none; }
}
`;

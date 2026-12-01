"use client";

import { useEffect, useState } from "react";
import { SIZE, type BrandubhState, type Player } from "@/lib/play/brandubh";

/**
 * タフルの演出（表示専用。ゲーム状態は変えない）。
 * 前回の盤と今の盤を比べて「どの駒がどこへ滑ったか・どれを取ったか」を求め、
 * 盤に重ねた絶対配置のレイヤーで動かす。CPU の手でも同じ演出になる。
 */

const SLIDE_BASE_MS = 200;
const SLIDE_PER_CELL_MS = 32;
const PINCH_STEP_MS = 120;

type Board = BrandubhState["board"];
type Piece = NonNullable<Board[number]>;
type Reason = NonNullable<BrandubhState["result"]>["reason"];

type BrandubhFx = {
  id: number;
  piece: Piece;
  from: number;
  to: number;
  slideMs: number;
  captures: { index: number; piece: Piece }[];
};

export type BrandubhFinale = {
  id: number;
  winner: Player;
  reason: Reason;
  /** 脱出した王の位置／捕獲された王の位置 */
  king: number | null;
  /** 演出の始まり（最後の一手が滑り終わるころ） */
  delayMs: number;
};

const rowCol = (i: number) => ({ row: Math.floor(i / SIZE), col: i % SIZE });

function samePiece(a: Board[number] | undefined, b: Board[number] | undefined) {
  return a?.player === b?.player && !!a?.king === !!b?.king;
}

function diffBoards(prev: Board, next: Board): Omit<BrandubhFx, "id"> | null {
  if (prev.length !== next.length) return null;
  const vacated: number[] = [];
  const filled: number[] = [];
  for (let i = 0; i < next.length; i++) {
    if (samePiece(prev[i], next[i])) continue;
    if (prev[i] && !next[i]) vacated.push(i);
    else if (!prev[i] && next[i]) filled.push(i);
    else return null;
  }
  if (filled.length !== 1) return null;
  const to = filled[0]!;
  const piece = next[to]!;
  const from = vacated.find((i) => samePiece(prev[i], piece));
  if (from == null) return null;
  const captured = vacated.filter((i) => i !== from && prev[i]!.player !== piece.player);
  if (captured.length + 1 !== vacated.length) return null;
  const a = rowCol(from);
  const b = rowCol(to);
  const dist = Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
  return {
    piece,
    from,
    to,
    slideMs: SLIDE_BASE_MS + dist * SLIDE_PER_CELL_MS,
    captures: captured.map((index) => ({ index, piece: prev[index]! })),
  };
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

export function useBrandubhFx(state: BrandubhState) {
  const { board, result } = state;
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const [prevResult, setPrevResult] = useState(result);
  const [fx, setFx] = useState<BrandubhFx | null>(null);
  const [finale, setFinale] = useState<BrandubhFinale | null>(null);

  let nextFx = fx;
  if (prevBoard !== board) {
    setPrevBoard(board);
    const diff = reduced ? null : diffBoards(prevBoard, board);
    if (diff) {
      nextFx = { ...diff, id: (fx?.id ?? 0) + 1 };
      setFx(nextFx);
    } else if (prevBoard.some((p, i) => !samePiece(p, board[i]))) {
      nextFx = null;
      setFx(null);
    }
  }
  if (prevResult !== result) {
    setPrevResult(result);
    if (result && result.winner !== null && !reduced) {
      const kingNow = board.findIndex((p) => p?.king);
      const capturedKing = nextFx?.captures.find((c) => c.piece.king)?.index ?? null;
      setFinale({
        id: (finale?.id ?? 0) + 1,
        winner: result.winner,
        reason: result.reason,
        king: result.reason === "king-captured" ? capturedKing : kingNow >= 0 ? kingNow : null,
        delayMs: nextFx ? nextFx.slideMs : 0,
      });
    } else {
      setFinale(null);
    }
  }

  const fxId = fx?.id;
  const fxTotal = fx ? fx.slideMs + fx.captures.length * PINCH_STEP_MS + 700 : 0;
  useEffect(() => {
    if (fxId == null) return;
    const t = window.setTimeout(() => setFx((cur) => (cur?.id === fxId ? null : cur)), fxTotal);
    return () => window.clearTimeout(t);
  }, [fxId, fxTotal]);

  return { fx, finale };
}

export function isBrandubhFxTarget(fx: BrandubhFx | null, index: number) {
  return fx?.to === index;
}

function cellStyle(index: number): React.CSSProperties {
  const { row, col } = rowCol(index);
  return {
    left: `${(col * 100) / SIZE}%`,
    top: `${(row * 100) / SIZE}%`,
    width: `${100 / SIZE}%`,
    height: `${100 / SIZE}%`,
  };
}

/** 盤の駒と同じ見た目 */
function Ghost({ piece, className = "", style }: { piece: Piece; className?: string; style?: React.CSSProperties }) {
  return (
    <span className="absolute inset-0 grid place-items-center">
      <span
        className={`relative grid size-[74%] place-items-center rounded-full border bg-gradient-to-br font-bold leading-none shadow-md ${
          piece.king
            ? "border-board-wood-dark from-board-kaya-hi to-board-maple-dark font-serif text-xl text-board-ink ring-2 ring-inset ring-board-wood sm:text-2xl"
            : piece.player === 0
              ? "border-board-ink from-board-wood to-board-ink text-sm text-board-kaya"
              : "border-board-wood-light from-board-kaya-hi to-board-kaya-dark text-sm text-board-ink"
        } ${className}`}
        style={style}
      >
        {piece.king ? "王" : piece.player === 0 ? "攻" : "守"}
      </span>
    </span>
  );
}

/** 盤（7×7 のグリッド）にぴったり重ねるレイヤー。グリッドを relative にして、その中に置く */
export function BrandubhFxLayer({ fx, finale }: { fx: BrandubhFx | null; finale: BrandubhFinale | null }) {
  return (
    <div className="bd-fx pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
      <style>{BRANDUBH_FX_CSS}</style>

      {finale && finale.reason === "king-captured" ? (
        /* 王の捕獲: 盤の外側から闇が王の位置へ向かって閉じていく（決着後もそのまま暗い） */
        <span key={`dark-${finale.id}`} className="absolute inset-0">
          <span
            className="bd-iris absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: `${finale.king != null ? ((rowCol(finale.king).col + 0.5) * 100) / SIZE : 50}%`,
              top: `${finale.king != null ? ((rowCol(finale.king).row + 0.5) * 100) / SIZE : 50}%`,
              animationDelay: `${finale.delayMs + 250}ms`,
            }}
          />
        </span>
      ) : null}

      {fx ? (
        <>
          {fx.captures.map((c, i) => {
            const delay = fx.slideMs + 60 + i * PINCH_STEP_MS;
            return (
              <span key={`cap-${fx.id}-${c.index}`} className="absolute" style={cellStyle(c.index)}>
                <Ghost
                  piece={c.piece}
                  className={c.piece.king ? "bd-king-fall" : "bd-pinch"}
                  style={{ animationDelay: `${delay}ms` }}
                />
                <span
                  className={`absolute inset-[6%] rounded-full ${c.piece.king ? "bd-king-flash" : "bd-flash"}`}
                  style={{ animationDelay: `${delay - 40}ms` }}
                />
              </span>
            );
          })}

          <span className="absolute" style={cellStyle(fx.to)}>
            <span className="bd-ripple absolute inset-[8%] rounded-full" style={{ animationDelay: `${fx.slideMs - 20}ms` }} />
          </span>
          <span
            key={`slide-${fx.id}`}
            className="bd-slide absolute"
            style={
              {
                ...cellStyle(fx.to),
                "--dx": `${(rowCol(fx.from).col - rowCol(fx.to).col) * 100}%`,
                "--dy": `${(rowCol(fx.from).row - rowCol(fx.to).row) * 100}%`,
                animationDuration: `${fx.slideMs}ms`,
              } as React.CSSProperties
            }
          >
            <Ghost piece={fx.piece} className="bd-lift" style={{ animationDuration: `${fx.slideMs}ms` }} />
          </span>
        </>
      ) : null}

      {finale && finale.reason === "escape" && finale.king != null ? (
        /* 王の脱出: 隅から金色の光の柱と放射 */
        <span key={`esc-${finale.id}`} className="absolute" style={cellStyle(finale.king)}>
          <span className="bd-beam absolute left-1/2 top-1/2" style={{ animationDelay: `${finale.delayMs}ms` }} />
          <span className="bd-rays absolute inset-[-120%] rounded-full" style={{ animationDelay: `${finale.delayMs + 80}ms` }} />
          <span className="bd-halo absolute inset-[-10%] rounded-full" style={{ animationDelay: `${finale.delayMs}ms` }} />
        </span>
      ) : null}

      {finale && finale.reason === "blocked" ? (
        <span key={`blk-${finale.id}`} className="absolute inset-0">
          <span className="bd-sweep absolute inset-y-0 -left-1/2 w-1/2" style={{ animationDelay: `${finale.delayMs}ms` }} />
        </span>
      ) : null}
    </div>
  );
}

const BRANDUBH_FX_CSS = `
.bd-slide {
  z-index: 3;
  animation-name: bd-slide;
  animation-timing-function: cubic-bezier(0.25, 0.8, 0.3, 1);
  animation-fill-mode: both;
}
@keyframes bd-slide {
  from { transform: translate(var(--dx), var(--dy)); }
  to { transform: translate(0, 0); }
}
.bd-lift { animation-name: bd-lift; animation-fill-mode: both; animation-timing-function: ease-out; }
@keyframes bd-lift {
  0% { transform: scale(1.14); box-shadow: 0 10px 12px rgba(0,0,0,0.5); }
  85% { transform: scale(1.04); }
  100% { transform: scale(1); }
}
.bd-ripple {
  opacity: 0;
  border: 2px solid rgba(255, 244, 214, 0.9);
  animation: bd-ripple 380ms ease-out forwards;
}
@keyframes bd-ripple {
  0% { opacity: 0.95; transform: scale(0.7); }
  100% { opacity: 0; transform: scale(1.5); }
}
.bd-pinch { animation: bd-pinch 420ms cubic-bezier(0.5, 0, 0.75, 0) both; }
@keyframes bd-pinch {
  0% { transform: scale(1); opacity: 1; filter: brightness(1); }
  30% { transform: scale(1.12); opacity: 1; filter: brightness(1.7); }
  70% { transform: scale(0.45, 1.1); opacity: 0.85; }
  100% { transform: scale(0.05, 0.5); opacity: 0; }
}
.bd-flash {
  opacity: 0;
  box-shadow: 0 0 0 2px rgba(248,113,113,0.95), 0 0 16px rgba(248,113,113,0.7);
  animation: bd-flash 420ms ease-out forwards;
}
@keyframes bd-flash {
  0% { opacity: 0; }
  25% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.2); }
}
.bd-king-fall { animation: bd-king-fall 1100ms ease-in both; }
@keyframes bd-king-fall {
  0% { transform: scale(1) rotate(0deg); opacity: 1; filter: brightness(1); }
  20% { transform: scale(1.12) rotate(-4deg); filter: brightness(1.5); }
  45% { transform: scale(1.02) rotate(8deg); filter: brightness(0.6) grayscale(0.6); }
  100% { transform: scale(0.6) rotate(28deg) translateY(10%); opacity: 0; filter: brightness(0.2) grayscale(1); }
}
.bd-king-flash {
  opacity: 0;
  box-shadow: 0 0 0 3px rgba(239,68,68,0.95), 0 0 26px 8px rgba(127,29,29,0.85);
  animation: bd-flash 700ms ease-out forwards;
}
.bd-iris {
  width: 0;
  opacity: 0;
  box-shadow: 0 0 0 200vmax rgba(6, 3, 8, 0.62), inset 0 0 18px 6px rgba(127, 29, 29, 0.9);
  animation: bd-iris 1500ms cubic-bezier(0.55, 0, 0.35, 1) both;
  z-index: 1;
}
@keyframes bd-iris {
  0% { width: 320%; opacity: 0; }
  15% { opacity: 1; }
  100% { width: 0%; opacity: 1; }
}
.bd-beam {
  width: 60%;
  height: 900%;
  margin: -450% 0 0 -30%;
  opacity: 0;
  background: linear-gradient(to bottom, rgba(253,230,138,0) 0%, rgba(253,230,138,0.85) 50%, rgba(253,230,138,0) 100%);
  filter: blur(2px);
  animation: bd-beam 1900ms ease-out both;
}
@keyframes bd-beam {
  0% { opacity: 0; transform: scaleX(0.2); }
  25% { opacity: 1; transform: scaleX(1.4); }
  100% { opacity: 0; transform: scaleX(0.7); }
}
.bd-rays {
  opacity: 0;
  background: repeating-conic-gradient(from 0deg, rgba(253,230,138,0.55) 0deg 8deg, transparent 8deg 30deg);
  -webkit-mask-image: radial-gradient(circle, black 0%, black 30%, transparent 70%);
  mask-image: radial-gradient(circle, black 0%, black 30%, transparent 70%);
  animation: bd-rays 1800ms ease-out both;
}
@keyframes bd-rays {
  0% { opacity: 0; transform: scale(0.3) rotate(0deg); }
  30% { opacity: 1; transform: scale(1) rotate(20deg); }
  100% { opacity: 0; transform: scale(1.2) rotate(50deg); }
}
.bd-halo {
  opacity: 0;
  box-shadow: 0 0 0 3px rgba(253,230,138,0.95), 0 0 26px 8px rgba(251,191,36,0.7);
  animation: bd-halo 1200ms ease-out 2 both;
}
@keyframes bd-halo {
  0% { opacity: 0; transform: scale(0.6); }
  30% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 0; transform: scale(1.5); }
}
.bd-sweep {
  background: linear-gradient(100deg, transparent 0%, rgba(253,230,138,0) 20%, rgba(253,230,138,0.38) 50%, rgba(253,230,138,0) 80%, transparent 100%);
  animation: bd-sweep 1500ms ease-in-out both;
}
@keyframes bd-sweep {
  from { transform: translateX(0) skewX(-12deg); }
  to { transform: translateX(400%) skewX(-12deg); }
}
@media (prefers-reduced-motion: reduce) {
  .bd-fx { display: none; }
}
`;

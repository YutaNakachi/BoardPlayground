"use client";

import { useEffect, useState } from "react";
import { SIZE, type Player } from "@/lib/play/hasami-shogi";

/**
 * はさみ将棋の演出（表示専用。ゲーム状態は変えない）。
 * 前回の盤と今の盤を比べて「どの駒がどこへ滑ったか・どれをはさんで取ったか」を求め、
 * 盤に重ねた絶対配置のレイヤーで動かす。CPU の手でも同じ演出になる。
 */

const PIECE_SHAPE = "[clip-path:polygon(50%_0,84%_14%,100%_100%,0_100%,16%_14%)]";
const CORNERS = new Set([0, SIZE - 1, SIZE * (SIZE - 1), SIZE * SIZE - 1]);
/** 1マスあたりの滑る時間（長い距離ほど少し長く） */
const SLIDE_BASE_MS = 200;
const SLIDE_PER_CELL_MS = 28;
const PINCH_STEP_MS = 130;

type Cell = Player | null;

type HasamiFx = {
  id: number;
  player: Player;
  from: number;
  to: number;
  slideMs: number;
  /** はさんで取った駒（着地点に近い順） */
  captures: { index: number; corner: boolean }[];
};

export type HasamiFinale = { id: number; winner: Player; cells: number[] };

const rowCol = (i: number) => ({ row: Math.floor(i / SIZE), col: i % SIZE });

function diffBoards(prev: readonly Cell[], next: readonly Cell[]): Omit<HasamiFx, "id"> | null {
  if (prev.length !== next.length) return null;
  const vacated: number[] = [];
  const filled: number[] = [];
  for (let i = 0; i < next.length; i++) {
    if (prev[i] === next[i]) continue;
    if (prev[i] !== null && next[i] === null) vacated.push(i);
    else if (prev[i] === null && next[i] !== null) filled.push(i);
    else return null;
  }
  if (filled.length !== 1) return null;
  const to = filled[0]!;
  const player = next[to]!;
  const from = vacated.find((i) => prev[i] === player);
  if (from == null) return null;
  const captured = vacated.filter((i) => i !== from && prev[i] !== player);
  if (captured.length + 1 !== vacated.length) return null;
  const a = rowCol(from);
  const b = rowCol(to);
  const dist = Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
  const t = rowCol(to);
  return {
    player,
    from,
    to,
    slideMs: SLIDE_BASE_MS + dist * SLIDE_PER_CELL_MS,
    captures: captured
      .map((index) => {
        const c = rowCol(index);
        return { index, corner: CORNERS.has(index), d: Math.abs(c.row - t.row) + Math.abs(c.col - t.col) };
      })
      .sort((x, y) => x.d - y.d)
      .map(({ index, corner }) => ({ index, corner })),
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

export function useHasamiShogiFx(board: readonly Cell[], winner: Player | null) {
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const [prevWinner, setPrevWinner] = useState(winner);
  const [fx, setFx] = useState<HasamiFx | null>(null);
  const [finale, setFinale] = useState<HasamiFinale | null>(null);

  if (prevBoard !== board) {
    setPrevBoard(board);
    const next = reduced ? null : diffBoards(prevBoard, board);
    if (next) {
      setFx({ ...next, id: (fx?.id ?? 0) + 1 });
    } else if (prevBoard.some((p, i) => p !== board[i])) {
      setFx(null);
    }
  }
  if (prevWinner !== winner) {
    setPrevWinner(winner);
    if (winner !== null && !reduced) {
      setFinale({
        id: (finale?.id ?? 0) + 1,
        winner,
        cells: board.flatMap((p, i) => (p === winner ? [i] : [])),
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

  const finaleId = finale?.id;
  useEffect(() => {
    if (finaleId == null) return;
    const t = window.setTimeout(() => setFinale((cur) => (cur?.id === finaleId ? null : cur)), 3400);
    return () => window.clearTimeout(t);
  }, [finaleId]);

  return { fx, finale };
}

export function isHasamiFxTarget(fx: HasamiFx | null, index: number) {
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
function HasamiPieceFace({ player }: { player: Player }) {
  return (
    <span className={`absolute inset-0 grid place-items-center bg-board-line ${PIECE_SHAPE} ${player === 1 ? "rotate-180" : ""}`}>
      <span className={`absolute inset-px bg-gradient-to-br from-board-kaya-hi to-board-kaya-hi-dark ${PIECE_SHAPE}`} />
      <span className="relative translate-y-[12%] font-serif text-base font-bold leading-none text-board-ink sm:text-xl">
        {player === 0 ? "歩" : "と"}
      </span>
    </span>
  );
}

function Ghost({ player, className = "", style }: { player: Player; className?: string; style?: React.CSSProperties }) {
  return (
    <span className="absolute inset-0 grid place-items-center">
      <span className={`relative h-[78%] w-[72%] drop-shadow-sm ${className}`} style={style}>
        <HasamiPieceFace player={player} />
      </span>
    </span>
  );
}

/** 盤（9×9 のグリッド）にぴったり重ねるレイヤー。グリッドを relative にして、その中に置く */
export function HasamiShogiFxLayer({ fx, finale }: { fx: HasamiFx | null; finale: HasamiFinale | null }) {
  return (
    <div className="hs-fx pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
      <style>{HASAMI_FX_CSS}</style>
      {fx ? (
        <>
          {fx.captures.map((c, i) => {
            const delay = fx.slideMs + 60 + i * PINCH_STEP_MS;
            return (
              <span key={`cap-${fx.id}-${c.index}`} className="absolute" style={cellStyle(c.index)}>
                {/* はさまれた瞬間に光る → 両側から押しつぶされて消える */}
                <Ghost player={fx.player === 0 ? 1 : 0} className="hs-pinch" style={{ animationDelay: `${delay}ms` }} />
                <span
                  className={`absolute inset-[6%] rounded-sm ${c.corner ? "hs-corner" : "hs-flash"}`}
                  style={{ animationDelay: `${delay - 40}ms` }}
                />
                {c.corner ? (
                  <span
                    className="hs-corner-burst absolute inset-[-60%] rounded-full"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ) : null}
              </span>
            );
          })}

          <span className="absolute" style={cellStyle(fx.to)}>
            <span
              className="hs-ripple absolute inset-[8%] rounded-sm"
              style={{ animationDelay: `${fx.slideMs - 20}ms` }}
            />
          </span>
          <span
            key={`slide-${fx.id}`}
            className="hs-slide absolute"
            style={
              {
                ...cellStyle(fx.to),
                "--dx": `${(rowCol(fx.from).col - rowCol(fx.to).col) * 100}%`,
                "--dy": `${(rowCol(fx.from).row - rowCol(fx.to).row) * 100}%`,
                animationDuration: `${fx.slideMs}ms`,
              } as React.CSSProperties
            }
          >
            <Ghost player={fx.player} className="hs-lift" style={{ animationDuration: `${fx.slideMs}ms` }} />
          </span>
        </>
      ) : null}

      {finale ? (
        <span key={`fin-${finale.id}`} className="absolute inset-0 overflow-hidden">
          <span className="hs-sweep absolute inset-y-0 -left-1/2 w-1/2" />
          {finale.cells.map((cell, i) => (
            <span key={cell} className="absolute" style={cellStyle(cell)}>
              <span className="hs-win absolute inset-[8%] rounded-md" style={{ animationDelay: `${300 + i * 70}ms` }} />
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}

const HASAMI_FX_CSS = `
.hs-slide {
  z-index: 3;
  animation-name: hs-slide;
  animation-timing-function: cubic-bezier(0.25, 0.8, 0.3, 1);
  animation-fill-mode: both;
}
@keyframes hs-slide {
  from { transform: translate(var(--dx), var(--dy)); }
  to { transform: translate(0, 0); }
}
.hs-lift { animation-name: hs-lift; animation-fill-mode: both; animation-timing-function: ease-out; }
@keyframes hs-lift {
  0% { transform: scale(1.14); filter: drop-shadow(0 6px 5px rgba(0,0,0,0.5)); }
  85% { transform: scale(1.04); }
  100% { transform: scale(1); filter: drop-shadow(0 1px 1px rgba(0,0,0,0.2)); }
}
.hs-ripple {
  opacity: 0;
  border: 2px solid rgba(255, 244, 214, 0.9);
  animation: hs-ripple 380ms ease-out forwards;
}
@keyframes hs-ripple {
  0% { opacity: 0.95; transform: scale(0.7); }
  100% { opacity: 0; transform: scale(1.45); }
}
.hs-pinch { animation: hs-pinch 420ms cubic-bezier(0.5, 0, 0.75, 0) both; }
@keyframes hs-pinch {
  0% { transform: scale(1, 1); opacity: 1; filter: brightness(1); }
  30% { transform: scale(1.1, 1.1); opacity: 1; filter: brightness(1.6) sepia(0.6) hue-rotate(-30deg) saturate(3); }
  70% { transform: scale(0.35, 1.15); opacity: 0.9; }
  100% { transform: scale(0.05, 0.6); opacity: 0; }
}
.hs-flash {
  opacity: 0;
  box-shadow: 0 0 0 2px rgba(248,113,113,0.95), 0 0 16px rgba(248,113,113,0.7);
  animation: hs-flash 420ms ease-out forwards;
}
@keyframes hs-flash {
  0% { opacity: 0; }
  20% { opacity: 1; }
  45% { opacity: 0.4; }
  65% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.15); }
}
.hs-corner {
  opacity: 0;
  box-shadow: 0 0 0 3px rgba(253,224,71,0.95), 0 0 22px 6px rgba(251,191,36,0.75);
  animation: hs-flash 520ms ease-out forwards;
}
.hs-corner-burst {
  opacity: 0;
  background: radial-gradient(circle, rgba(255,251,235,0.95) 0%, rgba(253,224,71,0.55) 30%, transparent 65%);
  animation: hs-corner-burst 620ms ease-out forwards;
}
@keyframes hs-corner-burst {
  0% { opacity: 0; transform: scale(0.3); }
  25% { opacity: 1; transform: scale(0.9); }
  100% { opacity: 0; transform: scale(1.4); }
}
.hs-sweep {
  background: linear-gradient(100deg, transparent 0%, rgba(253,230,138,0) 20%, rgba(253,230,138,0.38) 50%, rgba(253,230,138,0) 80%, transparent 100%);
  animation: hs-sweep 1500ms ease-in-out 150ms both;
}
@keyframes hs-sweep {
  from { transform: translateX(0) skewX(-12deg); }
  to { transform: translateX(400%) skewX(-12deg); }
}
.hs-win {
  opacity: 0;
  box-shadow: 0 0 0 2px rgba(253,230,138,0.95), 0 0 14px 3px rgba(251,191,36,0.6);
  animation: hs-win 1300ms ease-out both;
}
@keyframes hs-win {
  0% { opacity: 0; transform: scale(0.6); }
  35% { opacity: 1; transform: scale(1.08); }
  100% { opacity: 0; transform: scale(1.3); }
}
@media (prefers-reduced-motion: reduce) {
  .hs-fx { display: none; }
}
`;

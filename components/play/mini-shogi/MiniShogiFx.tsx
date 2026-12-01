"use client";

import { useEffect, useState } from "react";
import { ShogiPieceTile } from "@/components/play/shared/ShogiPieceTile";
import {
  miniShogiPieceLabel,
  type Board,
  type MiniPiece,
  type Player,
} from "@/lib/play/mini-shogi";

/**
 * 5五将棋の演出（表示専用。ゲーム状態は変えない）。
 * 前回の盤と今の盤を比べて「指した・打った・取った・成った」を求め、
 * 盤に重ねた絶対配置のレイヤーで動かす。CPU・オンラインの相手の手でも同じ演出になる。
 */

const SIZE = 5;
const SLIDE_MS = 260;
const DROP_MS = 300;

type MoveFx = {
  id: number;
  kind: "move" | "drop";
  /** move のときだけ */
  from: number | null;
  to: number;
  /** 動く前の駒（成りなら成る前の姿） */
  before: MiniPiece;
  after: MiniPiece;
  captured: MiniPiece | null;
};

export type MiniShogiFinale = {
  id: number;
  winner: Player;
  winnerKing: number | null;
  loserKing: number | null;
};

function rowCol(index: number) {
  return { row: Math.floor(index / SIZE), col: index % SIZE };
}

function samePiece(a: MiniPiece | null, b: MiniPiece | null) {
  return a?.type === b?.type && a?.player === b?.player && a?.promoted === b?.promoted;
}

function diffBoards(prev: Board, next: Board): Omit<MoveFx, "id"> | null {
  if (prev.length !== next.length) return null;
  const changed: number[] = [];
  for (let i = 0; i < next.length; i++) {
    if (!samePiece(prev[i] ?? null, next[i] ?? null)) changed.push(i);
  }
  if (changed.length === 1) {
    // 打つ: 空きマスに駒が現れた
    const to = changed[0]!;
    const after = next[to];
    if (prev[to] || !after) return null;
    return { kind: "drop", from: null, to, before: after, after, captured: null };
  }
  if (changed.length !== 2) return null;
  const from = changed.find((i) => prev[i] && !next[i]);
  const to = changed.find((i) => i !== from);
  if (from == null || to == null) return null;
  const before = prev[from]!;
  const after = next[to];
  if (!after || after.player !== before.player || after.type !== before.type) return null;
  const target = prev[to] ?? null;
  return {
    kind: "move",
    from,
    to,
    before,
    after,
    captured: target && target.player !== before.player ? target : null,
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

function findKing(board: Board, player: Player): number | null {
  const i = board.findIndex((p) => p?.type === "K" && p.player === player);
  return i < 0 ? null : i;
}

/** 盤の変化から演出を作る。演出中は着地先の本物の駒を隠す */
export function useMiniShogiFx(board: Board, winner: Player | null) {
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const [prevWinner, setPrevWinner] = useState(winner);
  const [fx, setFx] = useState<MoveFx | null>(null);
  const [finale, setFinale] = useState<MiniShogiFinale | null>(null);
  /** 持ち駒に駒が入ったときに光らせる（キーが変わるたびに再生） */
  const [handPulse, setHandPulse] = useState<[number, number]>([0, 0]);

  if (prevBoard !== board) {
    setPrevBoard(board);
    const next = reduced ? null : diffBoards(prevBoard, board);
    if (next) {
      setFx({ ...next, id: (fx?.id ?? 0) + 1 });
      if (next.captured) {
        const p = next.before.player;
        setHandPulse((cur) =>
          p === 0 ? [cur[0] + 1, cur[1]] : [cur[0], cur[1] + 1]
        );
      }
    } else if (prevBoard.some((p, i) => !samePiece(p, board[i] ?? null))) {
      setFx(null);
    }
  }
  if (prevWinner !== winner) {
    setPrevWinner(winner);
    if (winner !== null && !reduced) {
      setFinale({
        id: (finale?.id ?? 0) + 1,
        winner,
        winnerKing: findKing(board, winner),
        loserKing: findKing(board, winner === 0 ? 1 : 0),
      });
    } else {
      setFinale(null);
    }
  }

  const fxId = fx?.id;
  const fxLong = fx ? fx.before.promoted !== fx.after.promoted || fx.captured != null : false;
  useEffect(() => {
    if (fxId == null) return;
    const t = window.setTimeout(
      () => setFx((cur) => (cur?.id === fxId ? null : cur)),
      fxLong ? 1000 : 720
    );
    return () => window.clearTimeout(t);
  }, [fxId, fxLong]);

  const finaleId = finale?.id;
  useEffect(() => {
    if (finaleId == null) return;
    const t = window.setTimeout(
      () => setFinale((cur) => (cur?.id === finaleId ? null : cur)),
      3200
    );
    return () => window.clearTimeout(t);
  }, [finaleId]);

  return { fx, finale, handPulse };
}

export function isMiniShogiFxTarget(fx: MoveFx | null, index: number) {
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

function Tile({ piece, className = "", style }: { piece: MiniPiece; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={`absolute inset-0 flex items-center justify-center ${className}`} style={style}>
      <ShogiPieceTile label={miniShogiPieceLabel(piece)} player={piece.player} />
    </span>
  );
}

/** 盤（5×5 のグリッド）にぴったり重ねるレイヤー。親は relative にする */
export function MiniShogiFxLayer({
  fx,
  finale,
}: {
  fx: MoveFx | null;
  finale: MiniShogiFinale | null;
}) {
  const moveMs = fx?.kind === "drop" ? DROP_MS : SLIDE_MS;
  const promoting = fx != null && !fx.before.promoted && fx.after.promoted;
  return (
    <div className="ms-fx pointer-events-none absolute inset-0 z-20" aria-hidden>
      <style>{MINI_SHOGI_FX_CSS}</style>
      {fx ? (
        <>
          {/* 取られた駒: 弾かれて、取った側の持ち駒（駒台）の方へ飛んでいく */}
          {fx.captured ? (
            <span className="absolute" style={cellStyle(fx.to)}>
              <span
                className="ms-take absolute inset-0"
                style={
                  {
                    "--ty": `${
                      fx.before.player === 0
                        ? (SIZE - rowCol(fx.to).row) * 100 + 40
                        : -(rowCol(fx.to).row + 1) * 100 - 40
                    }%`,
                    "--tx": `${(1 - rowCol(fx.to).col) * 60}%`,
                    animationDelay: `${moveMs * 0.7}ms`,
                  } as React.CSSProperties
                }
              >
                <Tile piece={fx.captured} />
              </span>
              <span
                className="ms-hit absolute inset-[4%] rounded-full"
                style={{ animationDelay: `${moveMs * 0.7}ms` }}
              />
            </span>
          ) : null}

          {/* 着地の「パチッ」: 波紋と小さな粉 */}
          <span className="absolute" style={cellStyle(fx.to)}>
            <span
              className="ms-ripple absolute inset-[6%] rounded-full"
              style={{ animationDelay: `${moveMs - 30}ms` }}
            />
            {fx.kind === "drop" ? (
              <span
                className="ms-ripple ms-ripple-2 absolute inset-[6%] rounded-full"
                style={{ animationDelay: `${moveMs + 60}ms` }}
              />
            ) : null}
          </span>

          {/* 動く駒（指す: 滑る／打つ: 上から置く） */}
          <span
            key={`m-${fx.id}`}
            className={`absolute ${fx.kind === "drop" ? "ms-drop" : "ms-slide"}`}
            style={
              {
                ...cellStyle(fx.to),
                "--dx": `${fx.from != null ? (rowCol(fx.from).col - rowCol(fx.to).col) * 100 : 0}%`,
                "--dy": `${fx.from != null ? (rowCol(fx.from).row - rowCol(fx.to).row) * 100 : 0}%`,
                animationDuration: `${moveMs}ms`,
              } as React.CSSProperties
            }
          >
            {promoting ? (
              <>
                <Tile
                  piece={fx.before}
                  className="ms-flip-out"
                  style={{ animationDelay: `${moveMs + 40}ms` }}
                />
                <Tile
                  piece={fx.after}
                  className="ms-flip-in"
                  style={{ animationDelay: `${moveMs + 200}ms` }}
                />
              </>
            ) : (
              <Tile piece={fx.after} />
            )}
          </span>

          {/* 成り: 金色の光 */}
          {promoting ? (
            <span className="absolute" style={cellStyle(fx.to)}>
              <span
                className="ms-promote absolute inset-[-25%] rounded-full"
                style={{ animationDelay: `${moveMs + 160}ms` }}
              />
            </span>
          ) : null}
        </>
      ) : null}

      {finale ? (
        <span key={`fin-${finale.id}`} className="absolute inset-0">
          <span className="absolute inset-0 overflow-hidden rounded-md">
            <span className="ms-sweep absolute inset-y-0 -left-1/2 w-1/2" />
          </span>
          {finale.loserKing != null ? (
            <span className="absolute" style={cellStyle(finale.loserKing)}>
              <span className="ms-lose absolute inset-[2%] rounded-lg" />
            </span>
          ) : null}
          {finale.winnerKing != null ? (
            <span className="absolute" style={cellStyle(finale.winnerKing)}>
              <span className="ms-win absolute inset-[-6%] rounded-full" />
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

/** 持ち駒の枠に重ねる光（駒が入った瞬間）。枠は relative にする */
export function HandPulse({ pulse, player }: { pulse: number; player: Player }) {
  if (pulse === 0) return null;
  return (
    <span
      key={pulse}
      aria-hidden
      className={`ms-hand-pulse pointer-events-none absolute inset-0 rounded-xl ${player === 0 ? "ms-hand-0" : "ms-hand-1"}`}
    />
  );
}

export const MINI_SHOGI_FX_CSS = `
.ms-slide {
  z-index: 3;
  animation-name: ms-slide;
  animation-timing-function: cubic-bezier(0.3, 0.75, 0.3, 1);
  animation-fill-mode: both;
}
@keyframes ms-slide {
  0% { transform: translate(var(--dx), var(--dy)) scale(1.12); filter: drop-shadow(0 8px 6px rgba(0,0,0,0.5)); }
  85% { transform: translate(0, 0) scale(1.06); }
  100% { transform: translate(0, 0) scale(1); filter: drop-shadow(0 0 0 rgba(0,0,0,0)); }
}
.ms-drop {
  z-index: 3;
  animation-name: ms-drop;
  animation-timing-function: cubic-bezier(0.5, 0, 0.75, 0);
  animation-fill-mode: both;
}
@keyframes ms-drop {
  0% { opacity: 0; transform: translateY(-38%) scale(1.55); filter: drop-shadow(0 18px 10px rgba(0,0,0,0.45)); }
  40% { opacity: 1; }
  100% { opacity: 1; transform: translateY(0) scale(1); filter: drop-shadow(0 0 0 rgba(0,0,0,0)); }
}
.ms-ripple {
  opacity: 0;
  border: 2px solid rgba(255, 244, 214, 0.9);
  animation: ms-ripple 420ms ease-out forwards;
}
.ms-ripple-2 { border-width: 1px; }
@keyframes ms-ripple {
  0% { opacity: 0.95; transform: scale(0.55); }
  100% { opacity: 0; transform: scale(1.5); }
}
.ms-take { animation: ms-take 560ms cubic-bezier(0.4, 0, 0.6, 1) both; z-index: 2; }
@keyframes ms-take {
  0% { transform: translate(0, 0) rotate(0deg) scale(1); opacity: 1; filter: brightness(1); }
  18% { transform: translate(0, -8%) rotate(-12deg) scale(1.12); opacity: 1; filter: brightness(1.7); }
  100% { transform: translate(var(--tx), var(--ty)) rotate(180deg) scale(0.55); opacity: 0; filter: brightness(1); }
}
.ms-hit {
  opacity: 0;
  background: radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,214,150,0.55) 40%, transparent 70%);
  animation: ms-hit 320ms ease-out forwards;
}
@keyframes ms-hit {
  0% { opacity: 0; transform: scale(0.4); }
  30% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 0; transform: scale(1.6); }
}
.ms-flip-out { animation: ms-flip-out 160ms ease-in both; }
@keyframes ms-flip-out {
  from { transform: scaleX(1); }
  to { transform: scaleX(0); }
}
.ms-flip-in { transform: scaleX(0); animation: ms-flip-in 240ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
@keyframes ms-flip-in {
  from { transform: scaleX(0) scale(1.1); }
  to { transform: scaleX(1) scale(1); }
}
.ms-promote {
  opacity: 0;
  background: radial-gradient(circle, rgba(253,230,138,0.9) 0%, rgba(251,191,36,0.4) 38%, transparent 68%);
  animation: ms-promote 620ms ease-out forwards;
}
@keyframes ms-promote {
  0% { opacity: 0; transform: scale(0.3); }
  30% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.25); }
}
.ms-sweep {
  background: linear-gradient(100deg, transparent 0%, rgba(253,230,138,0) 20%, rgba(253,230,138,0.4) 50%, rgba(253,230,138,0) 80%, transparent 100%);
  animation: ms-sweep 1400ms ease-in-out 200ms both;
}
@keyframes ms-sweep {
  from { transform: translateX(0) skewX(-12deg); }
  to { transform: translateX(400%) skewX(-12deg); }
}
.ms-win {
  opacity: 0;
  box-shadow: 0 0 0 2px rgba(253,230,138,0.95), 0 0 22px 6px rgba(251,191,36,0.6);
  animation: ms-win 1100ms ease-out 250ms 2 both;
}
@keyframes ms-win {
  0% { opacity: 0; transform: scale(0.6); }
  35% { opacity: 1; transform: scale(1.04); }
  100% { opacity: 0; transform: scale(1.3); }
}
.ms-lose {
  opacity: 0;
  background: radial-gradient(circle, rgba(127,29,29,0.0) 30%, rgba(127,29,29,0.55) 100%);
  box-shadow: inset 0 0 0 2px rgba(248,113,113,0.7);
  animation: ms-lose 2600ms ease-out 150ms both;
}
@keyframes ms-lose {
  0% { opacity: 0; }
  15% { opacity: 1; }
  30% { opacity: 0.5; }
  45% { opacity: 1; }
  100% { opacity: 0; }
}
.ms-hand-pulse { opacity: 0; animation: ms-hand 700ms ease-out ${Math.round(SLIDE_MS * 0.7 + 420)}ms forwards; }
.ms-hand-0 { box-shadow: 0 0 0 2px rgba(255,92,138,0.9), 0 0 18px rgba(255,92,138,0.55); }
.ms-hand-1 { box-shadow: 0 0 0 2px rgba(56,189,248,0.9), 0 0 18px rgba(56,189,248,0.55); }
@keyframes ms-hand {
  0% { opacity: 0; }
  25% { opacity: 1; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .ms-fx, .ms-hand-pulse { display: none; }
}
`;

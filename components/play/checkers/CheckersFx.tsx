"use client";

import { useEffect, useState } from "react";
import { playerPieceClasses } from "@/lib/player-colors";
import type { Board, Piece, Player } from "@/lib/play/checkers";

/**
 * チェッカーの演出（表示専用。ゲーム状態は変えない）。
 * 前回の盤と今の盤を比べて「どの駒がどこへ動いたか・何を取ったか・成ったか」を求め、
 * 盤の上に重ねた絶対配置のレイヤーで動かす。CPU・オンラインの相手の手でも同じ演出になる。
 */

const SIZE = 8;
const SLIDE_MS = 240;
const JUMP_MS = 380;

type Slide = {
  from: number;
  to: number;
  piece: Piece;
  jump: boolean;
};

type Capture = { index: number; player: Player; king: boolean };

export type CheckersFx = {
  id: number;
  slide: Slide | null;
  captures: Capture[];
  crown: number | null;
};

export type CheckersFinale = { id: number; winner: Player; cells: number[] };

function rowCol(index: number) {
  return { row: Math.floor(index / SIZE), col: index % SIZE };
}

function diffBoards(prev: Board, next: Board): Omit<CheckersFx, "id"> | null {
  if (prev.length !== next.length) return null;
  const vacated: number[] = [];
  const filled: number[] = [];
  for (let i = 0; i < next.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (a && !b) vacated.push(i);
    else if (!a && b) filled.push(i);
  }
  // 1手で動く駒は1つ。それ以外（リセット・再戦など）は演出しない
  if (filled.length !== 1 || vacated.length < 1 || vacated.length > 2) return null;
  const to = filled[0]!;
  const landed = next[to]!;
  const from = vacated.find((i) => prev[i]?.player === landed.player);
  if (from == null) return null;
  const moved = prev[from]!;
  const captures = vacated
    .filter((i) => i !== from)
    .map((i) => ({ index: i, player: prev[i]!.player, king: prev[i]!.king }));
  const jump = Math.abs(rowCol(from).row - rowCol(to).row) === 2;
  return {
    slide: { from, to, piece: moved, jump },
    captures,
    crown: !moved.king && landed.king ? to : null,
  };
}

function sameBoard(a: Board, b: Board): boolean {
  return (
    a.length === b.length &&
    a.every((p, i) => p?.player === b[i]?.player && p?.king === b[i]?.king)
  );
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

/** 盤の変化から演出を作る。slide 中は着地先の本物の駒を隠す（hiddenIndex） */
export function useCheckersFx(board: Board, winner: Player | null) {
  const reduced = usePrefersReducedMotion();
  const [prevBoard, setPrevBoard] = useState(board);
  const [prevWinner, setPrevWinner] = useState(winner);
  const [fx, setFx] = useState<CheckersFx | null>(null);
  const [finale, setFinale] = useState<CheckersFinale | null>(null);

  if (prevBoard !== board) {
    setPrevBoard(board);
    const next = reduced ? null : diffBoards(prevBoard, board);
    if (next) {
      setFx({ ...next, id: (fx?.id ?? 0) + 1 });
    } else if (!sameBoard(prevBoard, board)) {
      // リセット・再戦などで盤が大きく変わった。同期で同じ盤が来ただけなら演出は続ける
      setFx(null);
    }
  }
  if (prevWinner !== winner) {
    setPrevWinner(winner);
    if (winner !== null && !reduced) {
      const cells = board.flatMap((p, i) => (p?.player === winner ? [i] : []));
      setFinale({ id: (finale?.id ?? 0) + 1, winner, cells });
    } else {
      setFinale(null);
    }
  }

  const fxId = fx?.id;
  const fxJump = fx?.slide?.jump ?? false;
  const fxCrown = fx?.crown != null;
  useEffect(() => {
    if (fxId == null) return;
    const total = (fxJump ? JUMP_MS : SLIDE_MS) + (fxCrown ? 900 : 520);
    const t = window.setTimeout(() => {
      setFx((cur) => (cur?.id === fxId ? null : cur));
    }, total);
    return () => window.clearTimeout(t);
  }, [fxId, fxJump, fxCrown]);

  const finaleId = finale?.id;
  useEffect(() => {
    if (finaleId == null) return;
    const t = window.setTimeout(() => {
      setFinale((cur) => (cur?.id === finaleId ? null : cur));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [finaleId]);

  return { fx, finale };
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

function GhostPiece({
  player,
  king,
  crownDelayMs,
}: {
  player: Player;
  king: boolean;
  /** 指定すると、その時間のあとに王冠が弾んで現れる（キングに成る瞬間） */
  crownDelayMs?: number;
}) {
  const crowning = crownDelayMs != null;
  return (
    <span
      className={`flex h-[74%] w-[74%] items-center justify-center rounded-full ${playerPieceClasses(player)}`}
    >
      {king || crowning ? (
        <span
          className={`select-none text-[1.45rem] leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] sm:text-[1.8rem] ${crowning ? "ck-crown-pop" : ""}`}
          style={crowning ? { animationDelay: `${crownDelayMs}ms` } : undefined}
        >
          👑
        </span>
      ) : null}
    </span>
  );
}

const SHARDS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 + (i % 2 ? 0.3 : 0);
  const dist = 120 + (i % 3) * 40;
  return {
    x: Math.round(Math.cos(angle) * dist),
    y: Math.round(Math.sin(angle) * dist),
    r: (i * 67) % 360,
  };
});

const SPARKS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2;
  return {
    x: Math.round(Math.cos(angle) * 95),
    y: Math.round(Math.sin(angle) * 95),
  };
});

const SHARD_COLOR: Record<Player, string> = { 0: "#ff8fb0", 1: "#7dd3fc" };

/** 盤（8×8 のグリッド）にぴったり重ねるレイヤー。親は relative にする */
export function CheckersFxLayer({
  fx,
  finale,
}: {
  fx: CheckersFx | null;
  finale: CheckersFinale | null;
}) {
  const slide = fx?.slide;
  const slideMs = slide?.jump ? JUMP_MS : SLIDE_MS;
  return (
    <div className="ck-fx pointer-events-none absolute inset-0 z-20" aria-hidden>
      <style>{CHECKERS_FX_CSS}</style>
      {fx && slide ? (
        <>
          {/* 取られた駒: ジャンプが真上を通るころに砕ける */}
          {fx.captures.map((c) => (
            <span
              key={`cap-${fx.id}-${c.index}`}
              className="absolute flex items-center justify-center"
              style={cellStyle(c.index)}
            >
              <span
                className="ck-shatter flex size-full items-center justify-center"
                style={{ animationDelay: `${slideMs * 0.45}ms` }}
              >
                <GhostPiece player={c.player} king={c.king} />
              </span>
              <span
                className="ck-flash absolute inset-[8%] rounded-full"
                style={{ animationDelay: `${slideMs * 0.45}ms` }}
              />
              {SHARDS.map((s, i) => (
                <span
                  key={i}
                  className="ck-shard absolute left-1/2 top-1/2 h-[18%] w-[10%] rounded-[2px]"
                  style={
                    {
                      background: SHARD_COLOR[c.player],
                      "--sx": `${s.x}%`,
                      "--sy": `${s.y}%`,
                      "--sr": `${s.r}deg`,
                      animationDelay: `${slideMs * 0.45}ms`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </span>
          ))}

          {/* 着地の波紋 */}
          <span
            className="absolute flex items-center justify-center"
            style={cellStyle(slide.to)}
          >
            <span
              className="ck-land absolute inset-[10%] rounded-full border-2 border-amber-100/80"
              style={{ animationDelay: `${slideMs - 20}ms` }}
            />
          </span>

          {/* 動いた駒（元のマスから着地先へ滑る／跳ぶ） */}
          <span
            key={`slide-${fx.id}`}
            className={`ck-slide absolute flex items-center justify-center ${slide.jump ? "ck-slide-jump" : ""}`}
            style={
              {
                ...cellStyle(slide.to),
                "--dx": `${(rowCol(slide.from).col - rowCol(slide.to).col) * 100}%`,
                "--dy": `${(rowCol(slide.from).row - rowCol(slide.to).row) * 100}%`,
                animationDuration: `${slideMs}ms`,
              } as React.CSSProperties
            }
          >
            <span
              className={`flex size-full items-center justify-center ${slide.jump ? "ck-hop" : "ck-lift"}`}
              style={{ animationDuration: `${slideMs}ms` }}
            >
              <GhostPiece
                player={slide.piece.player}
                king={slide.piece.king}
                crownDelayMs={fx.crown != null ? slideMs + 60 : undefined}
              />
            </span>
          </span>

          {/* キングに成った: きらめき */}
          {fx.crown != null ? (
            <span
              className="absolute flex items-center justify-center"
              style={cellStyle(fx.crown)}
            >
              <span
                className="ck-crown-glow absolute inset-[-20%] rounded-full"
                style={{ animationDelay: `${slideMs}ms` }}
              />
              {SPARKS.map((s, i) => (
                <span
                  key={i}
                  className="ck-spark absolute left-1/2 top-1/2 size-[16%]"
                  style={
                    {
                      "--sx": `${s.x}%`,
                      "--sy": `${s.y}%`,
                      animationDelay: `${slideMs + (i % 2) * 90}ms`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </span>
          ) : null}
        </>
      ) : null}

      {finale ? (
        <span key={`fin-${finale.id}`} className="absolute inset-0 overflow-hidden rounded-md">
          <span className="ck-sweep absolute inset-y-0 -left-1/2 w-1/2" />
          {finale.cells.map((cell, i) => (
            <span
              key={cell}
              className="absolute flex items-center justify-center"
              style={cellStyle(cell)}
            >
              <span
                className="ck-win-ring absolute inset-[6%] rounded-full"
                style={{ animationDelay: `${300 + i * 90}ms` }}
              />
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}

export function isCheckersSlideTarget(fx: CheckersFx | null, index: number) {
  return fx?.slide?.to === index;
}

const CHECKERS_FX_CSS = `
.ck-slide {
  animation-name: ck-slide;
  animation-timing-function: cubic-bezier(0.3, 0.7, 0.3, 1);
  animation-fill-mode: both;
  z-index: 3;
}
.ck-slide-jump { animation-timing-function: cubic-bezier(0.45, 0.05, 0.4, 1); }
@keyframes ck-slide {
  from { transform: translate(var(--dx), var(--dy)); }
  to { transform: translate(0, 0); }
}
.ck-lift { animation-name: ck-lift; animation-fill-mode: both; animation-timing-function: ease-out; }
@keyframes ck-lift {
  0% { transform: scale(1.1); filter: drop-shadow(0 6px 6px rgba(0,0,0,0.45)); }
  70% { transform: scale(1.06); }
  100% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(0,0,0,0)); }
}
.ck-hop { animation-name: ck-hop; animation-fill-mode: both; animation-timing-function: ease-in-out; }
@keyframes ck-hop {
  0% { transform: translateY(0) scale(1.08); filter: drop-shadow(0 4px 4px rgba(0,0,0,0.4)); }
  50% { transform: translateY(-42%) scale(1.32); filter: drop-shadow(0 22px 12px rgba(0,0,0,0.5)); }
  88% { transform: translateY(0) scale(0.94); }
  100% { transform: translateY(0) scale(1); filter: drop-shadow(0 0 0 rgba(0,0,0,0)); }
}
.ck-land { opacity: 0; animation: ck-land 420ms ease-out forwards; }
@keyframes ck-land {
  0% { opacity: 0.9; transform: scale(0.7); }
  100% { opacity: 0; transform: scale(1.45); }
}
.ck-shatter { animation: ck-shatter 300ms ease-in both; }
@keyframes ck-shatter {
  0% { opacity: 1; transform: scale(1); filter: brightness(1); }
  30% { opacity: 1; transform: scale(1.12); filter: brightness(1.9); }
  100% { opacity: 0; transform: scale(0.4) rotate(-25deg); filter: brightness(2.2); }
}
.ck-flash {
  opacity: 0;
  background: radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,240,200,0.6) 40%, transparent 70%);
  animation: ck-flash 360ms ease-out both;
}
@keyframes ck-flash {
  0% { opacity: 0; transform: scale(0.5); }
  25% { opacity: 1; transform: scale(1.1); }
  100% { opacity: 0; transform: scale(1.8); }
}
.ck-shard {
  opacity: 0;
  margin: -9% 0 0 -5%;
  box-shadow: 0 0 4px rgba(255,255,255,0.6);
  animation: ck-shard 560ms cubic-bezier(0.2, 0.7, 0.3, 1) forwards;
}
@keyframes ck-shard {
  0% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1); }
  100% { opacity: 0; transform: translate(var(--sx), var(--sy)) rotate(var(--sr)) scale(0.4); }
}
.ck-crown-pop { opacity: 0; animation: ck-crown-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
@keyframes ck-crown-pop {
  0% { opacity: 0; transform: translateY(-60%) scale(0.2) rotate(-20deg); }
  60% { opacity: 1; transform: translateY(0) scale(1.35) rotate(6deg); }
  100% { opacity: 1; transform: translateY(0) scale(1) rotate(0deg); }
}
.ck-crown-glow {
  opacity: 0;
  background: radial-gradient(circle, rgba(253,230,138,0.85) 0%, rgba(251,191,36,0.35) 40%, transparent 70%);
  animation: ck-crown-glow 760ms ease-out both;
}
@keyframes ck-crown-glow {
  0% { opacity: 0; transform: scale(0.4); }
  30% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.3); }
}
.ck-spark {
  opacity: 0;
  margin: -8% 0 0 -8%;
  background: #fde68a;
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
  filter: drop-shadow(0 0 3px rgba(253,224,71,0.9));
  animation: ck-spark 700ms ease-out both;
}
@keyframes ck-spark {
  0% { opacity: 0; transform: translate(0, 0) scale(0.3) rotate(0deg); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--sx), var(--sy)) scale(1.1) rotate(90deg); }
}
.ck-sweep {
  background: linear-gradient(100deg, transparent 0%, rgba(253,230,138,0.0) 20%, rgba(253,230,138,0.38) 50%, rgba(253,230,138,0) 80%, transparent 100%);
  animation: ck-sweep 1400ms ease-in-out 120ms both;
}
@keyframes ck-sweep {
  from { transform: translateX(0) skewX(-12deg); }
  to { transform: translateX(400%) skewX(-12deg); }
}
.ck-win-ring {
  opacity: 0;
  box-shadow: 0 0 0 2px rgba(253,230,138,0.9), 0 0 18px 4px rgba(251,191,36,0.55);
  animation: ck-win-ring 1300ms ease-out both;
}
@keyframes ck-win-ring {
  0% { opacity: 0; transform: scale(0.6); }
  35% { opacity: 1; transform: scale(1.08); }
  100% { opacity: 0; transform: scale(1.35); }
}
@media (prefers-reduced-motion: reduce) {
  .ck-fx { display: none; }
}
`;

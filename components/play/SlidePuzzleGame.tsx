"use client";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useState } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import {
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import {
  PlaySetupCard,
  PlaySetupSection,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import {
  isSlideSolved,
  shuffledSlide,
  SLIDE_SIZE_OPTIONS,
  slideMove,
  type SlideSize,
} from "@/lib/play/slide-puzzle";
import { playSfx } from "@/hooks/useSfx";

type Phase = "idle" | "playing" | "game-over";

function tileLabelClass(size: SlideSize): string {
  if (size === 3) return "min-h-14 text-2xl";
  if (size === 4) return "min-h-14 text-xl";
  if (size === 5) return "min-h-12 text-lg";
  return "min-h-10 text-base";
}

function boardMaxWidth(size: SlideSize): string {
  if (size <= 4) return "max-w-sm";
  if (size === 5) return "max-w-md";
  return "max-w-lg";
}

export function SlidePuzzleGame() {
  const { recordLocalPlay } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("idle");
  const [size, setSize] = useState<SlideSize>(4);
  const [board, setBoard] = useState<number[]>(() => shuffledSlide(4));
  const [moves, setMoves] = useState(0);

  const startGame = useCallback(() => {
    recordLocalPlay();
    setBoard(shuffledSlide(size));
    setMoves(0);
    setPhase("playing");
  }, [recordLocalPlay, size]);

  const tap = useCallback(
    (index: number) => {
      if (phase !== "playing") return;
      const next = slideMove(board, index, size);
      if (!next) {
        playSfx("error", { volume: 0.6 });
        return;
      }
      playSfx("slide", { volume: 0.8 });
      setBoard(next);
      setMoves((m) => m + 1);
      if (isSlideSolved(next, size)) setPhase("game-over");
    },
    [phase, board, size]
  );

  const backToSetup = useCallback(() => setPhase("idle"), []);
  usePlaySetupNavigation(phase === "idle", backToSetup);

  if (phase === "idle") {
    const lastTile = size * size - 1;
    return (
      <PlaySetupCard
        title="スライドパズル"
        description={`${size}×${size}の盤で、1〜${lastTile}の数字を順に並べます。空きマスの上下左右にあるタイルをタップして動かします。`}
      >
        <PlaySetupSection label="盤面サイズ">
          <div className="flex flex-wrap justify-center gap-2">
            {SLIDE_SIZE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSize(option)}
                className={`min-w-14 px-4 py-2 ${setupPillClass(size === option)}`}
              >
                {option}×{option}
              </button>
            ))}
          </div>
        </PlaySetupSection>
        <button type="button" onClick={startGame} className="btn-game">
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  const isGameOver = phase === "game-over";

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && (
        <ResultPanel
          variant="inline"
          solo
          winners={[0]}
          onReplay={() => setPhase("idle")}
          details={
            <p className="text-fg-muted">
              {size}×{size}を{moves}手で完成しました。
            </p>
          }
        />
      )}

      <p className="text-center text-sm text-fg-muted">
        {size}×{size} · 手数：
        <span className="sr-only">{moves}</span>
        <span key={moves} aria-hidden className="relative inline-grid overflow-hidden align-bottom tabular-nums">
          {moves > 0 && <span className="slide-count-out absolute inset-0 motion-reduce:hidden">{moves - 1}</span>}
          <span className={moves > 0 ? "slide-count-in" : undefined}>{moves}</span>
        </span>
      </p>
      <div data-board className={boardFrameClass("slate", `p-2 ${boardMaxWidth(size)}`)}>
        {/* タイルを数字で key して位置だけ動かす → スライドが滑らかに見える */}
        <div className={`relative aspect-square w-full ${isGameOver ? "slide-complete" : ""}`}>
          {board.map((value, index) => {
            if (value === 0) return null;
            const row = Math.floor(index / size);
            const col = index % size;
            const solvedHere = value === index + 1;
            return (
              <button
                key={value}
                type="button"
                onClick={() => tap(index)}
                aria-label={`${value}（${row + 1}行 ${col + 1}列）`}
                style={{
                  width: `${100 / size}%`,
                  height: `${100 / size}%`,
                  animationDelay: `${(row + col) * 65}ms`,
                  transform: `translate(${col * 100}%, ${row * 100}%)`,
                }}
                className="absolute left-0 top-0 p-[3px] transition-transform duration-150 ease-out focus-visible:outline-none motion-reduce:transition-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-white"
              >
                <span
                  style={{ animationDelay: "inherit" }}
                  className={`flex h-full w-full items-center justify-center rounded-lg font-display font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_3px_6px_rgba(0,0,0,0.45)] transition-colors hover:brightness-110 motion-reduce:transition-none ${tileLabelClass(size)} ${isGameOver ? "slide-wave" : ""} ${
                    solvedHere
                      ? "bg-gradient-to-br from-accent-strong to-accent-strong-hover text-white"
                      : "bg-gradient-to-br from-surface-overlay to-surface-raised text-fg ring-1 ring-surface-border"
                  }`}
                >
                  {value}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <style jsx>{`
        @media (prefers-reduced-motion: no-preference) {
          .slide-count-in { animation: slide-count-in 200ms ease-out both; }
          .slide-count-out { animation: slide-count-out 200ms ease-out both; }
          .slide-wave { animation: slide-wave 540ms ease-in-out both; }
          .slide-complete {
            animation: slide-lift 1050ms 420ms ease-in-out both;
          }
        }
        @keyframes slide-count-in {
          from { transform: translateY(100%); }
        }
        @keyframes slide-count-out {
          to { transform: translateY(-100%); }
        }
        @keyframes slide-wave {
          45% { transform: translateY(-6px) scale(1.04); filter: brightness(1.65); }
        }
        @keyframes slide-lift {
          50% { transform: translateY(-9px) scale(1.015); }
        }
      `}</style>

    </div>
  );
}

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
      if (!next) return;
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
        description={`${size}×${size}の盤で、1〜${lastTile}の数字を順に並べます。空きマスに隣接するタイルをタップして動かします。`}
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
        {size}×{size} · 手数：{moves}
      </p>
      <div data-board className={boardFrameClass("slate", `p-2 ${boardMaxWidth(size)}`)}>
        {/* タイルを数字で key して位置だけ動かす → スライドが滑らかに見える */}
        <div className="relative aspect-square w-full">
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
                  transform: `translate(${col * 100}%, ${row * 100}%)`,
                }}
                className="absolute left-0 top-0 p-[3px] transition-transform duration-150 ease-out focus-visible:outline-none motion-reduce:transition-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-white"
              >
                <span
                  className={`flex h-full w-full items-center justify-center rounded-lg font-display font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_3px_6px_rgba(0,0,0,0.45)] transition-colors hover:brightness-110 ${tileLabelClass(size)} ${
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

    </div>
  );
}

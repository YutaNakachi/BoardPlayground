"use client";

import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  GOAL_STEP,
  type PlayerId,
  type RevealedMine,
} from "@/lib/play/jirai-glico";

type Props = {
  positions: [number, number];
  /** 視点プレイヤーの未公開地雷（自分だけ） */
  ownMines: number[];
  revealed: RevealedMine[];
  viewer: PlayerId | null;
  highlightStep?: number | null;
  explodeStep?: number | null;
  /** さらに詰めた表示（地雷配置フェーズなど） */
  compact?: boolean;
};

/** 表示専用。4列に折りたたみ、上ほど高い段。 */
const COLS = 4;
const STEPS = GOAL_STEP + 1; // 0..46

function displayStep(step: number): number {
  return Math.min(Math.max(0, step), GOAL_STEP);
}

/** 列ごと・高い段が上。列0が低段側。 */
function columnSteps(col: number): number[] {
  const perCol = Math.ceil(STEPS / COLS);
  const start = col * perCol;
  const end = Math.min(STEPS - 1, start + perCol - 1);
  const steps: number[] = [];
  for (let s = end; s >= start; s -= 1) steps.push(s);
  return steps;
}

export function JiraiGlicoStairs({
  positions,
  ownMines,
  revealed,
  viewer,
  highlightStep = null,
  explodeStep = null,
  compact = false,
}: Props) {
  const shown: [number, number] = [
    displayStep(positions[0]),
    displayStep(positions[1]),
  ];
  const hi =
    highlightStep === null || highlightStep === undefined
      ? null
      : displayStep(highlightStep);
  const boom =
    explodeStep === null || explodeStep === undefined
      ? null
      : displayStep(explodeStep);

  return (
    <div
      data-board
      className={`rounded-2xl border border-surface-border bg-surface-raised ${
        compact ? "p-1.5" : "p-2 sm:p-2.5"
      }`}
      role="group"
      aria-label="階段（0〜46段）"
    >
      <div
        className={`grid grid-cols-4 ${compact ? "gap-0.5" : "gap-1"}`}
      >
        {Array.from({ length: COLS }, (_, col) => (
          <div
            key={col}
            className={`flex flex-col ${compact ? "gap-px" : "gap-0.5"}`}
          >
            {columnSteps(col).map((step) => {
              const ownMark = ownMines.includes(step);
              const revealedHere = revealed.filter((m) => m.step === step);
              const tokens = ([0, 1] as PlayerId[]).filter(
                (p) => shown[p] === step
              );
              const isGoal = step === GOAL_STEP;
              const exploding = boom === step;
              const highlighted = hi === step;

              return (
                <div
                  key={step}
                  aria-label={`${step}段目`}
                  className={`relative flex items-center justify-between rounded-sm border ${
                    compact
                      ? "min-h-[14px] px-0.5 py-px"
                      : "min-h-[18px] px-1 py-0.5 sm:min-h-[20px]"
                  } ${
                    isGoal
                      ? "border-accent/50 bg-accent/10"
                      : "border-surface-border/80 bg-surface-overlay/50"
                  } ${highlighted ? "ring-1 ring-accent" : ""}`}
                >
                  <span
                    className={`tabular-nums leading-none ${
                      compact ? "text-[8px]" : "text-[9px] sm:text-[10px]"
                    } ${isGoal ? "font-bold text-accent" : "text-fg-subtle"}`}
                  >
                    {step}
                  </span>
                  <span className="flex items-center gap-px">
                    {ownMark && (
                      <span
                        aria-label="自分の地雷"
                        className={`inline-block rounded-[1px] bg-accent-warm ${
                          compact ? "size-1" : "size-1.5"
                        }`}
                      />
                    )}
                    {revealedHere.map((m) => (
                      <span
                        key={`${m.owner}-${m.step}-${m.disabled}`}
                        aria-label={
                          m.disabled
                            ? `公開・無効の地雷（プレイヤー${m.owner + 1}）`
                            : `公開中の地雷（プレイヤー${m.owner + 1}）`
                        }
                        className={`inline-block rounded-[1px] ${
                          compact ? "size-1" : "size-1.5"
                        } ${
                          m.disabled ? "bg-fg-subtle/50" : "bg-accent-strong"
                        }`}
                      />
                    ))}
                    {tokens.map((p) => {
                      const style = getPlayerTurnStyle(p);
                      return (
                        <span
                          key={p}
                          aria-label={`プレイヤー${p + 1}のコマ`}
                          className={`inline-block rounded-full ${style.piece} ${
                            compact ? "size-1.5" : "size-2 sm:size-2.5"
                          }`}
                        />
                      );
                    })}
                  </span>
                  {exploding && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0 animate-ping rounded-sm bg-accent-strong/40 motion-reduce:animate-none"
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p
        className={`text-center text-fg-subtle ${
          compact ? "mt-1 text-[9px]" : "mt-1.5 text-[10px] sm:text-xs"
        }`}
      >
        46段以上はゴール位置に表示
        {viewer !== null ? " · 暖色＝自分の地雷" : ""}
        {" · "}濃いピンク＝公開地雷
      </p>
    </div>
  );
}

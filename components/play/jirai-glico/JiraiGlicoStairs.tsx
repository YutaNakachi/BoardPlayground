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
  /** 地雷配置中の選択 */
  selectingMines?: number[];
  onToggleMine?: (step: number) => void;
  minePlacement?: boolean;
  highlightStep?: number | null;
  explodeStep?: number | null;
};

const LEFT_MAX = 23;

function stepInLeft(step: number): boolean {
  return step <= LEFT_MAX;
}

/** 左列 0〜23・右列 24〜46。上ほど高い段。 */
function columnSteps(side: "left" | "right"): number[] {
  if (side === "left") {
    return Array.from({ length: LEFT_MAX + 1 }, (_, i) => LEFT_MAX - i);
  }
  return Array.from({ length: GOAL_STEP - LEFT_MAX }, (_, i) => GOAL_STEP - i);
}

export function JiraiGlicoStairs({
  positions,
  ownMines,
  revealed,
  viewer,
  selectingMines = [],
  onToggleMine,
  minePlacement = false,
  highlightStep = null,
  explodeStep = null,
}: Props) {
  return (
    <div
      data-board
      className="rounded-2xl border border-surface-border bg-surface-raised p-2 sm:p-3"
      role="group"
      aria-label="階段（0〜46段）"
    >
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        {(["left", "right"] as const).map((side) => (
          <div key={side} className="flex flex-col gap-0.5">
            {columnSteps(side).map((step) => {
              const selected = selectingMines.includes(step);
              const ownMark = ownMines.includes(step);
              const revealedHere = revealed.filter((m) => m.step === step);
              const canPlace =
                minePlacement &&
                Boolean(onToggleMine) &&
                step >= 1 &&
                step <= 45;
              const tokens = ([0, 1] as PlayerId[]).filter(
                (p) => positions[p] === step
              );
              const isGoal = step === GOAL_STEP;
              const exploding = explodeStep === step;
              const highlighted = highlightStep === step;

              const inner = (
                <>
                  <span
                    className={`text-[10px] tabular-nums leading-none sm:text-xs ${
                      isGoal ? "font-bold text-accent" : "text-fg-subtle"
                    }`}
                  >
                    {step}
                  </span>
                  <div className="mt-0.5 flex min-h-[14px] flex-wrap items-center justify-center gap-0.5">
                    {ownMark && (
                      <span
                        aria-label="自分の地雷"
                        className="inline-block size-1.5 rounded-sm bg-accent-warm sm:size-2"
                        title="自分の地雷"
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
                        className={`inline-block size-1.5 rounded-sm sm:size-2 ${
                          m.disabled
                            ? "bg-fg-subtle/50"
                            : "bg-accent-strong"
                        }`}
                      />
                    ))}
                    {tokens.map((p) => {
                      const style = getPlayerTurnStyle(p);
                      return (
                        <span
                          key={p}
                          aria-label={`プレイヤー${p + 1}のコマ`}
                          className={`inline-block size-2.5 rounded-full sm:size-3 ${style.piece} ring-1 ${style.pieceRing}`}
                        />
                      );
                    })}
                  </div>
                  {exploding && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0 animate-ping rounded-md bg-accent-strong/40 motion-reduce:animate-none"
                    />
                  )}
                </>
              );

              const className = `relative flex min-h-8 flex-col items-center justify-center rounded-md border px-0.5 py-0.5 sm:min-h-9 ${
                isGoal
                  ? "border-accent/50 bg-accent/10"
                  : "border-surface-border bg-surface-overlay/60"
              } ${highlighted ? "ring-2 ring-accent" : ""} ${
                selected ? "ring-2 ring-accent-warm" : ""
              } ${canPlace ? "cursor-pointer hover:border-accent/40" : ""}`;

              if (canPlace) {
                return (
                  <button
                    key={step}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${step}段目${selected ? "、選択中" : ""}`}
                    onClick={() => onToggleMine?.(step)}
                    className={`${className} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[color:var(--focus-ring)]`}
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <div
                  key={step}
                  className={className}
                  aria-label={`${step}段目`}
                >
                  {inner}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[10px] text-fg-subtle sm:text-xs">
        左：0〜{LEFT_MAX}段 · 右：{LEFT_MAX + 1}〜{GOAL_STEP}段
        {viewer !== null ? " · 暖色＝自分の地雷" : ""}
        {" · "}濃いピンク＝公開地雷
      </p>
    </div>
  );
}

export function isLeftColumnStep(step: number): boolean {
  return stepInLeft(step);
}

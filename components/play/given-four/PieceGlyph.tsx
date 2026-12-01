"use client";

import type { PieceId } from "@/lib/play/given-four";
import { pieceTraits } from "@/lib/play/given-four";
import { pieceAriaLabel } from "@/lib/play/given-four/labels";

type Size = "sm" | "md" | "lg";

const SIZE_CLASS: Record<Size, string> = {
  sm: "h-9 w-9 sm:h-10 sm:w-10",
  md: "h-12 w-12 sm:h-14 sm:w-14",
  lg: "h-20 w-20 sm:h-24 sm:w-24",
};

type Props = {
  piece: PieceId;
  size?: Size;
  className?: string;
  /** 勝利ラインなどで強調 */
  highlight?: boolean;
  /** true のとき装飾のみ（親がラベルを持つ） */
  decorative?: boolean;
};

/**
 * 4性質を色・縦幅・輪郭・穴で同時に示す（色だけに依存しない）。
 * shade: 明/暗の塗り、height: 縦長/短、shape: 丸/角、top: 中央の穴の有無
 */
export function PieceGlyph({
  piece,
  size = "md",
  className = "",
  highlight = false,
  decorative = false,
}: Props) {
  const t = pieceTraits(piece);
  const light = t.shade === 0;
  const tall = t.height === 0;
  const round = t.shape === 0;
  const hole = t.top === 0;

  const bodyFill = light ? "fill-board-maple" : "fill-board-ink";
  const bodyStroke = light ? "stroke-board-ink/50" : "stroke-board-maple/50";
  const holeFill = light ? "fill-board-ink/55" : "fill-board-maple/35";
  const bumpFill = light ? "fill-board-ink/25" : "fill-board-maple/40";

  // viewBox 内で高さ差を出す（高い=上に伸びる、低い=下寄りで低い）
  const top = tall ? 8 : 28;
  const bottom = 92;
  const cx = 50;
  const cy = (top + bottom) / 2;
  const rx = round ? 28 : 30;
  const ry = (bottom - top) / 2;

  return (
    <span
      className={[
        "relative inline-flex items-center justify-center",
        SIZE_CLASS[size],
        highlight
          ? "rounded-lg ring-2 ring-accent shadow-[0_0_16px_rgba(255,92,138,0.45)]"
          : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : pieceAriaLabel(piece)}
      role={decorative ? undefined : "img"}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden>
        {round ? (
          <ellipse
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            className={`${bodyFill} ${bodyStroke}`}
            strokeWidth={3}
          />
        ) : (
          <rect
            x={cx - rx}
            y={top}
            width={rx * 2}
            height={bottom - top}
            rx={6}
            className={`${bodyFill} ${bodyStroke}`}
            strokeWidth={3}
          />
        )}
        {hole ? (
          <circle cx={cx} cy={cy - (tall ? 6 : 2)} r={tall ? 11 : 9} className={holeFill} />
        ) : (
          <ellipse
            cx={cx}
            cy={cy - (tall ? 10 : 4)}
            rx={12}
            ry={5}
            className={bumpFill}
          />
        )}
        {/* 形の補助：角は四隅ドット、丸は外周の細い弧で触覚的に区別 */}
        {!round && (
          <>
            <circle cx={cx - rx + 6} cy={top + 6} r={2.2} className={bumpFill} />
            <circle cx={cx + rx - 6} cy={top + 6} r={2.2} className={bumpFill} />
          </>
        )}
      </svg>
    </span>
  );
}

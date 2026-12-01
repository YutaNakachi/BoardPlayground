"use client";

import type { PieceId } from "@/lib/play/given-four";
import { pieceTraits } from "@/lib/play/given-four";
import { pieceAriaLabel } from "@/lib/play/given-four/labels";

type Size = "sm" | "md" | "lg";

const SIZE_CLASS: Record<Size, string> = {
  sm: "h-10 w-9 sm:h-11 sm:w-10",
  md: "h-[3.25rem] w-[2.85rem] sm:h-14 sm:w-12",
  lg: "h-20 w-[4.25rem] sm:h-24 sm:w-[5.25rem]",
};

type Props = {
  piece: PieceId;
  size?: Size;
  className?: string;
  /** 勝利ラインなどで強調 */
  highlight?: boolean;
  /** true のとき装飾のみ（親がラベルを持つ） */
  decorative?: boolean;
  /** トレー選択中など持ち上げ表示 */
  lifted?: boolean;
};

/** ホバー行用の短い性質ラベル（明・高・丸・穴） */
export function shortTraitChips(piece: PieceId): readonly [string, string, string, string] {
  const t = pieceTraits(piece);
  return [
    t.shade === 0 ? "明" : "暗",
    t.height === 0 ? "高" : "低",
    t.shape === 0 ? "丸" : "角",
    t.top === 0 ? "穴" : "平",
  ];
}

/**
 * 斜め上から見た立体風の駒。
 * 色=木目の濃さ＋縁の太さ、高さ=胴の長さ、形=円柱/角柱、上面=穴/平。
 */
export function PieceGlyph({
  piece,
  size = "md",
  className = "",
  highlight = false,
  decorative = false,
  lifted = false,
}: Props) {
  const t = pieceTraits(piece);
  const light = t.shade === 0;
  const tall = t.height === 0;
  const round = t.shape === 0;
  const hole = t.top === 0;
  const uid = `gf-p${piece}-${size}`;

  // 明るい木は細い縁、暗い木は太い縁で色以外でも区別
  const strokeW = light ? 1.4 : 2.4;
  const maple = { hi: "#f0d4a0", mid: "#e2b878", dark: "#c9964e", edge: "#8a5a28" };
  const walnut = { hi: "#6b4630", mid: "#3d2414", dark: "#1f120a", edge: "#0d0704" };
  const c = light ? maple : walnut;

  // 高さ比 roughly 2:1（高い胴が長い）
  const topY = tall ? 18 : 48;
  const baseY = 96;
  const cx = 50;

  return (
    <span
      className={[
        "relative inline-flex items-center justify-center",
        SIZE_CLASS[size],
        lifted ? "gf-piece-lift z-10" : "",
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
      <svg viewBox="0 0 100 110" className="h-full w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`${uid}-side`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={c.dark} />
            <stop offset="35%" stopColor={c.mid} />
            <stop offset="70%" stopColor={c.hi} />
            <stop offset="100%" stopColor={c.dark} />
          </linearGradient>
          <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.mid} />
            <stop offset="100%" stopColor={c.dark} />
          </linearGradient>
          <radialGradient id={`${uid}-top`} cx="38%" cy="35%" r="70%">
            <stop offset="0%" stopColor={c.hi} />
            <stop offset="55%" stopColor={c.mid} />
            <stop offset="100%" stopColor={c.dark} />
          </radialGradient>
          <radialGradient id={`${uid}-hole`} cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#0a0604" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#1a1008" stopOpacity="0.95" />
          </radialGradient>
        </defs>

        {/* 床影 */}
        <ellipse
          cx={cx}
          cy={baseY + 6}
          rx={round ? 28 : 30}
          ry={7}
          fill="rgba(0,0,0,0.38)"
        />

        {round ? (
          <CylinderBody
            uid={uid}
            cx={cx}
            topY={topY}
            baseY={baseY}
            stroke={c.edge}
            strokeW={strokeW}
            hole={hole}
            light={light}
          />
        ) : (
          <PrismBody
            uid={uid}
            cx={cx}
            topY={topY}
            baseY={baseY}
            stroke={c.edge}
            strokeW={strokeW}
            hole={hole}
            light={light}
          />
        )}
      </svg>
    </span>
  );
}

function CylinderBody({
  uid,
  cx,
  topY,
  baseY,
  stroke,
  strokeW,
  hole,
  light,
}: {
  uid: string;
  cx: number;
  topY: number;
  baseY: number;
  stroke: string;
  strokeW: number;
  hole: boolean;
  light: boolean;
}) {
  const rx = 26;
  const ry = 11;
  return (
    <g>
      {/* 胴 */}
      <path
        d={`M ${cx - rx} ${topY} L ${cx - rx} ${baseY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${baseY} L ${cx + rx} ${topY} Z`}
        fill={`url(#${uid}-side)`}
        stroke={stroke}
        strokeWidth={strokeW}
      />
      {/* 前面のわずかな影 */}
      <path
        d={`M ${cx - rx * 0.55} ${topY + 2} L ${cx - rx * 0.55} ${baseY - 2} A ${rx * 0.55} ${ry * 0.7} 0 0 0 ${cx + rx * 0.2} ${baseY - 1}`}
        fill="rgba(0,0,0,0.12)"
      />
      {/* 上面 */}
      <ellipse
        cx={cx}
        cy={topY}
        rx={rx}
        ry={ry}
        fill={`url(#${uid}-top)`}
        stroke={stroke}
        strokeWidth={strokeW}
      />
      {hole ? (
        <>
          <ellipse
            cx={cx}
            cy={topY + 1}
            rx={rx * 0.42}
            ry={ry * 0.42}
            fill={`url(#${uid}-hole)`}
          />
          <ellipse
            cx={cx}
            cy={topY - 1}
            rx={rx * 0.42}
            ry={ry * 0.42}
            fill="none"
            stroke={light ? "rgba(42,22,10,0.45)" : "rgba(226,184,120,0.25)"}
            strokeWidth={1.2}
          />
        </>
      ) : (
        <ellipse
          cx={cx - 4}
          cy={topY - 3}
          rx={10}
          ry={3.5}
          fill="rgba(255,255,255,0.28)"
        />
      )}
    </g>
  );
}

function PrismBody({
  uid,
  cx,
  topY,
  baseY,
  stroke,
  strokeW,
  hole,
  light,
}: {
  uid: string;
  cx: number;
  topY: number;
  baseY: number;
  stroke: string;
  strokeW: number;
  hole: boolean;
  light: boolean;
}) {
  const half = 24;
  const skew = 10;
  // 上面四隅（奥・右・手前・左）
  const tl = { x: cx - half + skew * 0.2, y: topY - 6 };
  const tr = { x: cx + half + skew * 0.35, y: topY - 2 };
  const br = { x: cx + half - skew * 0.15, y: topY + 10 };
  const bl = { x: cx - half - skew * 0.25, y: topY + 5 };
  const depth = baseY - topY;

  return (
    <g>
      {/* 左側面 */}
      <path
        d={`M ${bl.x} ${bl.y} L ${tl.x} ${tl.y} L ${tl.x} ${tl.y + depth} L ${bl.x} ${bl.y + depth} Z`}
        fill={`url(#${uid}-front)`}
        stroke={stroke}
        strokeWidth={strokeW}
      />
      {/* 右側面（明るめ） */}
      <path
        d={`M ${br.x} ${br.y} L ${tr.x} ${tr.y} L ${tr.x} ${tr.y + depth} L ${br.x} ${br.y + depth} Z`}
        fill={`url(#${uid}-side)`}
        stroke={stroke}
        strokeWidth={strokeW}
      />
      {/* 前面 */}
      <path
        d={`M ${bl.x} ${bl.y} L ${br.x} ${br.y} L ${br.x} ${br.y + depth} L ${bl.x} ${bl.y + depth} Z`}
        fill={`url(#${uid}-front)`}
        stroke={stroke}
        strokeWidth={strokeW}
        opacity={0.95}
      />
      {/* 上面 */}
      <path
        d={`M ${tl.x} ${tl.y} L ${tr.x} ${tr.y} L ${br.x} ${br.y} L ${bl.x} ${bl.y} Z`}
        fill={`url(#${uid}-top)`}
        stroke={stroke}
        strokeWidth={strokeW}
      />
      {hole ? (
        <path
          d={`M ${cx - 9} ${topY - 1} L ${cx + 8} ${topY + 1} L ${cx + 7} ${topY + 7} L ${cx - 10} ${topY + 5} Z`}
          fill={`url(#${uid}-hole)`}
          stroke={light ? "rgba(42,22,10,0.5)" : "rgba(226,184,120,0.28)"}
          strokeWidth={1}
        />
      ) : (
        <path
          d={`M ${cx - 10} ${topY - 2} L ${cx + 2} ${topY - 3} L ${cx + 6} ${topY + 1} L ${cx - 6} ${topY + 2} Z`}
          fill="rgba(255,255,255,0.26)"
        />
      )}
      {/* 角の強調ドット */}
      <circle cx={tl.x} cy={tl.y} r={1.6} fill={stroke} opacity={0.55} />
      <circle cx={tr.x} cy={tr.y} r={1.6} fill={stroke} opacity={0.55} />
      <circle cx={br.x} cy={br.y} r={1.6} fill={stroke} opacity={0.55} />
      <circle cx={bl.x} cy={bl.y} r={1.6} fill={stroke} opacity={0.55} />
    </g>
  );
}

"use client";

import Image from "next/image";
import { useEffect, useId, useState, type CSSProperties } from "react";
import { useEnglish } from "@/hooks/useEnglish";
import {
  domeRise,
  type ChipSize,
  type OverheatState,
} from "@/lib/play/overheat-chicken";
import { playSfx, useSfxOnChange } from "@/hooks/useSfx";

const RIM_Y = 360;
/** 写真の上の余白と、底より下の空きを枠から外す。ドームの頂点は残す。 */
const FRAME_TOP = 236;
const FRAME_BOTTOM = 1044;
const FRAME_H = FRAME_BOTTOM - FRAME_TOP;
const DOME_CX = 432;
const DOME_RX = 214;
/** 杯の内側の底。厚いガラスの台には入れない。 */
const WATER_BOTTOM = 870;
const COIN_R = 58;
/** 杯の内側の底。チップはここへ沈んで重なる。 */
const COIN_FLOOR = 792;
/** 絵の大きさ。水位の上がりに合わせ、小ほど小さい。 */
const CHIP_DRAW: Record<ChipSize, number> = {
  s: 0.62,
  m: 0.8,
  l: 1,
};
function scatterUnit(seed: number, index: number): number {
  let n = Math.imul(Math.floor(seed * 997) + 1, 374761393) + Math.imul(index + 11, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 4294967296;
}

/** 底の幅を使い、対局の seed で決まる位置に置く。描き直しで動かない。 */
function chipSpot(index: number, seed: number, radius: number): [number, number, number] {
  const across = scatterUnit(seed, index * 2) * 2 - 1;
  const lift = scatterUnit(seed, index * 2 + 1);
  const reach = Math.max(52, 172 - radius * 0.42);
  const dx = across * reach;
  const up = lift * 18;
  const spin = scatterUnit(seed, index + 40) * 360;
  return [dx, up, spin];
}

/** 写真の外縁。y, 左, 右。 */
const OUTER: readonly (readonly [number, number, number])[] = [
  [360, 164, 702],
  [520, 180, 686],
  [640, 191, 674],
  [760, 203, 662],
  [860, 212, 652],
  [940, 220, 645],
];

const BOWL =
  "M 190 362 L 202 480 L 215 620 L 227 740 L 238 820 L 250 845 L 330 862 L 432 870 L 534 862 L 614 845 L 626 820 L 637 740 L 650 620 L 664 480 L 676 362 Z";

function wallX(y: number, side: -1 | 1): number {
  let y0 = OUTER[0][0];
  let left = OUTER[0][1];
  let right = OUTER[0][2];
  const last = OUTER[OUTER.length - 1];
  let y1 = last[0];
  let left1 = last[1];
  let right1 = last[2];
  for (let i = 0; i < OUTER.length - 1; i += 1) {
    if (y >= OUTER[i][0] && y <= OUTER[i + 1][0]) {
      y0 = OUTER[i][0];
      left = OUTER[i][1];
      right = OUTER[i][2];
      y1 = OUTER[i + 1][0];
      left1 = OUTER[i + 1][1];
      right1 = OUTER[i + 1][2];
      break;
    }
  }
  const t = (y - y0) / Math.max(1, y1 - y0);
  const x = side < 0 ? left + (left1 - left) * t : right + (right1 - right) * t;
  return x;
}

function sideX(x: number, side: -1 | 1): number {
  return side < 0 ? x : 864 - x;
}

function chain(points: readonly (readonly [number, number])[], move: boolean): string {
  const n = (v: number) => v.toFixed(1);
  let d = `${move ? "M" : "L"} ${n(points[0][0])} ${n(points[0][1])}`;
  if (points.length < 3) {
    for (let i = 1; i < points.length; i += 1) d += ` L ${n(points[i][0])} ${n(points[i][1])}`;
    return d;
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    d += ` Q ${n(points[i][0])} ${n(points[i][1])} ${n(mx)} ${n(my)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${n(last[0])} ${n(last[1])}`;
  return d;
}

function band(
  a: readonly (readonly [number, number])[],
  b: readonly (readonly [number, number])[],
): string {
  return `${chain(a, true)} ${chain([...b].reverse(), false)} Z`;
}

type LiquidRibbon = { body: string; glint: string };

/** 中心線から帯を作り、光の側にだけ細い反射を足す。 */
function liquidRibbon(
  samples: readonly (readonly [number, number, number, number])[],
  side: -1 | 1,
): LiquidRibbon {
  const bodyA: [number, number][] = [];
  const bodyB: [number, number][] = [];
  const glintA: [number, number][] = [];
  const glintB: [number, number][] = [];
  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    let nx = -ty;
    let ny = tx;
    const [x, y, w, gw] = samples[i];
    bodyA.push([x + nx * w, y + ny * w]);
    bodyB.push([x - nx * w, y - ny * w]);
    if (nx * side * 0.4 + ny * -1 < 0) {
      nx = -nx;
      ny = -ny;
    }
    const shift = Math.min(w * 0.34, Math.max(0.2, w - gw - 0.3));
    glintA.push([x + nx * (shift + gw), y + ny * (shift + gw)]);
    glintB.push([x + nx * Math.max(0, shift - gw), y + ny * Math.max(0, shift - gw)]);
  }
  return { body: band(bodyA, bodyB), glint: band(glintA, glintB) };
}

/** 溢れた筋。縁の角から曲面を伝い、途中で滴になって止まるか、足もとの水たまりへ入る。 */
type Rivulet = {
  /** 外縁から内側への寄り。ガラスの手前の面を伝う。 */
  inset: number;
  /** 半分の太さ。 */
  width: number;
  /** 止まる高さ。 */
  end: number;
  /** 足もとの水たまりまで届く。 */
  merge?: boolean;
  phase: number;
  /** 伝い落ち始めるまでの秒。 */
  delay: number;
};

const RIVULETS: readonly Rivulet[] = [
  { inset: 3, width: 3.6, end: 940, merge: true, phase: 0.3, delay: 0.15 },
  { inset: 16, width: 2.7, end: 720, phase: 1.7, delay: 0.45 },
  { inset: 30, width: 2.1, end: 560, phase: 2.9, delay: 0.75 },
];

/** 座標は左に溢れたときで書き、反対側は折り返す。 */
function rivulet(r: Rivulet, side: -1 | 1): LiquidRibbon {
  const pts: [number, number, number, number][] = [];
  const add = (x: number, y: number, w: number) =>
    pts.push([x, y, w, Math.max(0.05, w * 0.3)]);
  const x0 = wallX(RIM_Y, -1) + r.inset;
  // 縁の上で髪の毛ほどから始まり、角を巻いて太る。
  add(x0 + 8, 345.5, r.width * 0.12);
  add(x0 + 3.5, 347.6, r.width * 0.42);
  add(x0 + 1.2, 351.2, r.width * 0.72);
  add(x0 + 1.4, 356.4, r.width * 0.9);
  add(x0 + 3, 363, r.width);
  const span = Math.max(1, r.end - 380);
  let lastX = x0;
  for (let y = 380; y <= r.end; y += 28) {
    const t = (y - 380) / span;
    lastX = wallX(y, -1) + r.inset + Math.sin(y / 46 + r.phase) * 1.8 * (0.4 + t);
    add(lastX, y, r.width * (1 - 0.18 * t));
  }
  if (r.merge) {
    // 足の外側の丸みに沿って水たまりへ。
    add(wallX(940, -1) + r.inset + 1, 952, r.width * 1.05);
    add(232 + r.inset * 0.3, 966, r.width * 1.3);
    add(246 + r.inset * 0.3, 976, r.width * 1.1);
    add(256 + r.inset * 0.3, 982, 0.3);
  } else {
    // 表面張力で先が丸い滴になる。
    add(lastX, r.end + 6, r.width * 1.4);
    add(lastX, r.end + 11, r.width * 1.3);
    add(lastX, r.end + 15, r.width * 0.6);
    add(lastX, r.end + 17, 0.15);
  }
  return liquidRibbon(
    pts.map(([x, y, w, g]) => [sideX(x, side), y, w, g]),
    side,
  );
}

/** 閉じたなめらかな輪郭。 */
function closedSmooth(points: readonly (readonly [number, number])[]): string {
  const n = (v: number) => v.toFixed(1);
  const mid = (a: readonly [number, number], b: readonly [number, number]) =>
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  const start = mid(points[points.length - 1], points[0]);
  let d = `M ${n(start[0])} ${n(start[1])}`;
  for (let i = 0; i < points.length; i += 1) {
    const m = mid(points[i], points[(i + 1) % points.length]);
    d += ` Q ${n(points[i][0])} ${n(points[i][1])} ${n(m[0])} ${n(m[1])}`;
  }
  return `${d} Z`;
}

/** 足もとに薄く広がる水たまり。輪郭は対局の seed で不規則に揺らす。 */
function spillPuddle(side: -1 | 1, seed: number): string {
  const cx = 236;
  const cy = 996;
  const rx = 160;
  const ry = 20;
  const a1 = scatterUnit(seed, 71) * 6.28;
  const a2 = scatterUnit(seed, 72) * 6.28;
  const a3 = scatterUnit(seed, 73) * 6.28;
  const pts: [number, number][] = [];
  const count = 22;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const wobble =
      1 + 0.14 * Math.sin(3 * a + a1) + 0.09 * Math.sin(5 * a + a2) + 0.05 * Math.sin(8 * a + a3);
    // 外側（杯から遠い側）へ長く伸びる。
    const stretch = Math.cos(a) < 0 ? 1.12 : 0.86;
    const x = cx + Math.cos(a) * rx * stretch * wobble;
    const y = cy + Math.sin(a) * ry * wobble;
    pts.push([sideX(x, side), y]);
  }
  return closedSmooth(pts);
}

type Props = {
  state: OverheatState;
  label: string;
};

/** カウンターの奥の縁。杯の足はこの線より手前に立つ。 */
const COUNTER_Y = 944;
/** 足の底。接地の影と映り込みの基準。 */
const BASE_Y = 980;
/** チップの落下。水面に届くまでがこの割合。 */
const FALL_SEC = 1.15;
const HIT_AT = 0.3;
/** 液を通して見えるチップは、杯の丸みでわずかに横へ広がる。 */
const MAGNIFY_X = 1.04;

/** 泡。x, 出る y, 半径, 秒, 遅れ秒。対局によらず固定。 */
const BUBBLES: readonly (readonly [number, number, number, number, number])[] = [
  [262, 820, 3.2, 5.6, 0],
  [318, 846, 2.2, 4.4, 1.9],
  [548, 834, 3.6, 6.2, 0.8],
  [600, 812, 2.4, 4.9, 3.1],
  [404, 852, 2, 5.2, 2.4],
  [470, 840, 2.8, 6.8, 4.2],
];

/** 液の中を斜めに走る光の帯。cx, cy, rx, ry, 角度, 秒。 */
const CAUSTICS: readonly (readonly [number, number, number, number, number, number])[] = [
  [330, 560, 30, 230, -14, 7.5],
  [470, 620, 18, 250, -10, 9.5],
  [580, 540, 12, 200, -16, 8.5],
];

/** はねる滴。横へ, 上へ, 半径。 */
const DROPLETS: readonly (readonly [number, number, number])[] = [
  [-34, -46, 4.2],
  [-14, -70, 3.2],
  [18, -62, 3.6],
  [38, -40, 2.8],
];

/** 水面の高さ。ふくらみは楕円の上半分。 */
function surfaceAt(x: number, ry: number): number {
  const t = (x - DOME_CX) / DOME_RX;
  return RIM_Y - ry * Math.sqrt(Math.max(0, 1 - t * t));
}

function vars(values: Record<string, string>): CSSProperties {
  return values as CSSProperties;
}

const GLASS_CSS = `
  .oh-wobble {
    transform-box: fill-box;
    transform-origin: center;
    animation: oh-wobble var(--wobble-sec) ease-in-out infinite;
  }
  @keyframes oh-wobble {
    0%, 100% { transform: translateX(var(--wobble-px)); }
    50% { transform: translateX(calc(var(--wobble-px) * -1)); }
  }
  .oh-jolt {
    transform-box: fill-box;
    transform-origin: center;
    animation: oh-jolt 1s ease-out ${(FALL_SEC * HIT_AT).toFixed(2)}s both;
  }
  @keyframes oh-jolt {
    0% { transform: scale(1, 1); }
    16% { transform: scale(0.985, 1.32); }
    36% { transform: scale(1.008, 0.84); }
    56% { transform: scale(1, 1.1); }
    76% { transform: scale(1, 0.96); }
    100% { transform: scale(1, 1); }
  }
  .oh-fall {
    animation: oh-fall ${FALL_SEC}s both;
  }
  @keyframes oh-fall {
    0% {
      transform: translateY(var(--oh-air));
      animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45);
    }
    ${HIT_AT * 100}% {
      transform: translateY(var(--oh-hit));
      animation-timing-function: cubic-bezier(0.12, 0.7, 0.3, 1);
    }
    100% { transform: translateY(0); }
  }
  .oh-ring {
    transform-box: fill-box;
    transform-origin: center;
    opacity: 0;
    animation: oh-ring 0.95s ease-out var(--oh-delay) forwards;
  }
  @keyframes oh-ring {
    0% { transform: scale(0.12); opacity: 0.95; }
    100% { transform: scale(1.6); opacity: 0; }
  }
  .oh-drop {
    opacity: 0;
    animation: oh-drop 0.75s var(--oh-delay) forwards;
  }
  @keyframes oh-drop {
    0% {
      transform: translate(0, 0);
      opacity: 1;
      animation-timing-function: cubic-bezier(0.2, 0.8, 0.4, 1);
    }
    45% {
      transform: translate(calc(var(--oh-dx) * 0.55), var(--oh-up));
      opacity: 1;
      animation-timing-function: cubic-bezier(0.6, 0, 0.9, 0.6);
    }
    100% { transform: translate(var(--oh-dx), 8px); opacity: 0; }
  }
  .oh-bubble {
    opacity: 0;
    animation: oh-rise var(--oh-dur) linear var(--oh-delay) infinite;
  }
  @keyframes oh-rise {
    0% { transform: translate(0, 0); opacity: 0; }
    12% { opacity: 0.85; }
    50% { transform: translate(4px, calc(var(--oh-rise) * 0.5)); }
    88% { opacity: 0.85; }
    100% { transform: translate(-2px, var(--oh-rise)); opacity: 0; }
  }
  .oh-caustic {
    animation: oh-drift var(--oh-dur) ease-in-out infinite alternate;
  }
  @keyframes oh-drift {
    from { transform: translateX(-22px); }
    to { transform: translateX(22px); }
  }
  .oh-glow {
    animation: oh-glow 3.4s ease-in-out infinite alternate;
  }
  @keyframes oh-glow {
    from { opacity: 0.45; }
    to { opacity: 1; }
  }
  .oh-spill .oh-run {
    animation: oh-run 1.1s cubic-bezier(0.45, 0, 0.55, 1) 0.2s both;
  }
  @keyframes oh-run {
    from { clip-path: inset(0 0 100% 0); }
    to { clip-path: inset(0 0 0 0); }
  }
  .oh-puddle {
    transform-box: fill-box;
  }
  .oh-spill .oh-puddle {
    animation: oh-puddle 1.1s cubic-bezier(0.2, 0.7, 0.3, 1) 1s both;
  }
  @keyframes oh-puddle {
    from { transform: scale(0.06, 0.3); opacity: 0; }
    to { transform: scale(1, 1); opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .oh-wobble, .oh-jolt, .oh-fall, .oh-caustic, .oh-glow,
    .oh-spill .oh-run, .oh-spill .oh-puddle {
      animation: none;
    }
    .oh-ring, .oh-drop, .oh-bubble {
      display: none;
    }
  }
`;

export function OverheatGlass({ state, label }: Props) {
  const en = useEnglish();
  const rawId = useId().replace(/:/g, "");
  const id = (name: string) => `overheat-${rawId}-${name}`;
  const url = (name: string) => `url(#${id(name)})`;
  const over = state.winner !== null;
  const spillSide: -1 | 1 = scatterUnit(state.visual.seed, 7) < 0.5 ? -1 : 1;
  const ry = over ? 32 : domeRise(state);
  const surface = RIM_Y - ry;
  const pastWobble = ry - state.visual.wobbleAt;
  const wobble = !over && pastWobble >= 0;
  const wobblePx = Math.min(6, 1.6 + Math.max(0, pastWobble) * 0.025);
  const wobbleSec = Math.max(0.45, 1.2 - Math.max(0, pastWobble) * 0.004);
  const reducedMotion = usePrefersReducedMotion();
  const motion = !reducedMotion;
  /** この手番に入れたチップだけ落とす。オンラインの相手の手も同じく動く。 */
  const freshFrom = state.chips.length - state.placed;
  const hitDelay = `${(FALL_SEC * HIT_AT).toFixed(2)}s`;
  // チップが水に落ちる音。水位（隠れた限界までの近さ）では音を変えない。
  // 溢れたときだけ（見た目でも分かる瞬間に）しぶきを足す。
  useSfxOnChange(state.chips.length, (n, prev) => {
    if (n <= prev) return;
    const hitMs = Math.round(FALL_SEC * HIT_AT * 1000);
    playSfx("splash", { delayMs: hitMs });
    playSfx("coin-drop", { delayMs: Math.round(FALL_SEC * 1000), volume: 0.6 });
    if (state.winner !== null) {
      playSfx("splash", { delayMs: hitMs + 220, volume: 1.3 });
      playSfx("crumble", { delayMs: hitMs + 260, volume: 0.6 });
    }
  });

  const chips = state.chips.map((chip, index) => {
    const radius = COIN_R * CHIP_DRAW[chip.size];
    const [dx, up, spin] = chipSpot(index, state.visual.seed, radius);
    const cx = DOME_CX + dx;
    const cy = COIN_FLOOR - up + COIN_R - radius;
    const seenX = DOME_CX + dx * MAGNIFY_X;
    const hitY = surfaceAt(seenX, ry);
    return {
      key: index,
      player: chip.player,
      radius,
      cx,
      cy,
      spin,
      seenX,
      hitY,
      fresh: index >= freshFrom,
      air: Math.min(FRAME_TOP - radius - 8, hitY - 150) - cy,
      hit: hitY - radius * 0.35 - cy,
    };
  });

  const rimLeft = wallX(RIM_Y, -1) + 26;
  const rimRight = wallX(RIM_Y, 1) - 26;

  return (
    <div className="mx-auto !mt-1 w-full max-w-[340px] sm:max-w-[380px] lg:max-w-[400px]">
      <style>{GLASS_CSS}</style>
      <div
        className="relative w-full overflow-hidden"
        style={{ aspectRatio: `864 / ${FRAME_H}` }}
        role="img"
        aria-label={label}
      >
        <div
          className="absolute left-0 w-full"
          style={{
            top: `${(-FRAME_TOP / FRAME_H) * 100}%`,
            height: `${(1152 / FRAME_H) * 100}%`,
          }}
        >
          <svg
            viewBox="0 0 864 1152"
            className="absolute inset-0 h-full w-full"
            aria-hidden
          >
            <defs>
              {/* 店の明かり。杯の後ろから暖かく照らす。 */}
              <radialGradient
                id={id("spot")}
                cx="432"
                cy="620"
                r="1"
                gradientTransform="translate(432 620) scale(420 390) translate(-432 -620)"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#ffb45e" stopOpacity="0.34" />
                <stop offset="45%" stopColor="#e07a2c" stopOpacity="0.13" />
                <stop offset="100%" stopColor="#e07a2c" stopOpacity="0" />
              </radialGradient>
              <linearGradient
                id={id("counter")}
                x1="0"
                y1={COUNTER_Y}
                x2="0"
                y2="1152"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#3a2414" />
                <stop offset="40%" stopColor="#21140b" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#0c0705" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={id("side-fade")} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#000" />
                <stop offset="28%" stopColor="#fff" />
                <stop offset="72%" stopColor="#fff" />
                <stop offset="100%" stopColor="#000" />
              </linearGradient>
              <mask
                id={id("counter-mask")}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width="864"
                height="1152"
              >
                <rect x="0" y="0" width="864" height="1152" fill={url("side-fade")} />
              </mask>
              <radialGradient
                id={id("pool-light")}
                cx="432"
                cy="986"
                r="1"
                gradientTransform="translate(432 986) scale(340 64) translate(-432 -986)"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#ffbf73" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#ffbf73" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={id("contact")} cx="0.5" cy="0.5" r="0.5">
                <stop offset="0%" stopColor="#000" stopOpacity="0.85" />
                <stop offset="60%" stopColor="#000" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#000" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={id("base-glow")} cx="0.5" cy="0.4" r="0.5">
                <stop offset="0%" stopColor="#ffb04a" stopOpacity="0.5" />
                <stop offset="55%" stopColor="#d9781f" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#d9781f" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={id("reflect")} cx="0.5" cy="0.3" r="0.5">
                <stop offset="0%" stopColor="#f0a24c" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#f0a24c" stopOpacity="0" />
              </radialGradient>
              {/* ウイスキーのような琥珀。底ほど濃い。 */}
              <linearGradient
                id={id("body")}
                x1="0"
                y1="300"
                x2="0"
                y2={WATER_BOTTOM}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#f7c672" />
                <stop offset="14%" stopColor="#e9a144" />
                <stop offset="52%" stopColor="#bd6a1e" />
                <stop offset="100%" stopColor="#6c3210" />
              </linearGradient>
              {/* 丸い杯の厚み。両端が暗く、中央にうっすら光。 */}
              <linearGradient
                id={id("shade")}
                x1="190"
                y1="0"
                x2="676"
                y2="0"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#2a0c00" stopOpacity="0.55" />
                <stop offset="16%" stopColor="#2a0c00" stopOpacity="0" />
                <stop offset="40%" stopColor="#fff0c8" stopOpacity="0.12" />
                <stop offset="60%" stopColor="#fff0c8" stopOpacity="0" />
                <stop offset="84%" stopColor="#2a0c00" stopOpacity="0" />
                <stop offset="100%" stopColor="#2a0c00" stopOpacity="0.6" />
              </linearGradient>
              <linearGradient
                id={id("tint")}
                x1="0"
                y1="420"
                x2="0"
                y2={WATER_BOTTOM}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#d98a2e" stopOpacity="0.16" />
                <stop offset="70%" stopColor="#9c4d14" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#4c2006" stopOpacity="0.55" />
              </linearGradient>
              <radialGradient id={id("caustic")} cx="0.5" cy="0.5" r="0.5">
                <stop offset="0%" stopColor="#fff2cf" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#fff2cf" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={id("floor-light")} cx="0.5" cy="0.5" r="0.5">
                <stop offset="0%" stopColor="#ffd98f" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#ffd98f" stopOpacity="0" />
              </radialGradient>
              <linearGradient
                id={id("dome")}
                x1="0"
                y1={surface}
                x2="0"
                y2={RIM_Y + 6}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#ffe2a6" />
                <stop offset="45%" stopColor="#f6c470" />
                <stop offset="100%" stopColor="#f2b862" />
              </linearGradient>
              <radialGradient id={id("spec")} cx="0.5" cy="0.5" r="0.5">
                <stop offset="0%" stopColor="#fff" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#fff8e6" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#fff8e6" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={id("sheen")} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#fff4d6" stopOpacity="0" />
                <stop offset="25%" stopColor="#fff4d6" stopOpacity="0.9" />
                <stop offset="60%" stopColor="#fffaf0" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#fff4d6" stopOpacity="0" />
              </linearGradient>
              <radialGradient id={id("glint")} cx="0.5" cy="0.5" r="0.5">
                <stop offset="0%" stopColor="#fff" stopOpacity="1" />
                <stop offset="35%" stopColor="#fff6e0" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#fff6e0" stopOpacity="0" />
              </radialGradient>
              <linearGradient
                id={id("floor")}
                x1="0"
                y1="856"
                x2="0"
                y2="876"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#fff" />
                <stop offset="100%" stopColor="#000" />
              </linearGradient>
              <clipPath id={id("meniscus")} clipPathUnits="userSpaceOnUse">
                <rect x="150" y="300" width="564" height="42" />
              </clipPath>
              <clipPath id={id("above-rim")} clipPathUnits="userSpaceOnUse">
                <rect x="0" y="0" width="864" height={RIM_Y + 1.5} />
              </clipPath>
              <clipPath id={id("bowl")} clipPathUnits="userSpaceOnUse">
                <path d={BOWL} />
              </clipPath>
              <mask
                id={id("mask")}
                maskUnits="userSpaceOnUse"
                x="0"
                y="0"
                width="864"
                height="1152"
              >
                <rect x="0" y="0" width="864" height="856" fill="#fff" />
                <rect x="0" y="856" width="864" height="24" fill={url("floor")} />
              </mask>
            </defs>

            {/* 舞台: 明かり、カウンター、接地の影 */}
            <rect x="0" y="0" width="864" height="1152" fill={url("spot")} />
            <g mask={url("counter-mask")}>
              <rect x="0" y={COUNTER_Y} width="864" height={1152 - COUNTER_Y} fill={url("counter")} />
              <line
                x1="0"
                y1={COUNTER_Y + 0.5}
                x2="864"
                y2={COUNTER_Y + 0.5}
                stroke="#ffcf8f"
                strokeOpacity="0.28"
                strokeWidth="1.5"
              />
              <rect x="0" y={COUNTER_Y} width="864" height={1152 - COUNTER_Y} fill={url("pool-light")} />
            </g>
            {/* 琥珀を通った光がカウンターに落ちる */}
            <ellipse cx="432" cy={BASE_Y + 18} rx="230" ry="34" fill={url("reflect")} />
            <ellipse cx="432" cy={BASE_Y - 4} rx="246" ry="20" fill={url("contact")} />
            <ellipse
              cx="432"
              cy="918"
              rx="214"
              ry="58"
              fill={url("base-glow")}
              className="oh-glow"
            />

            {/* 液の本体 */}
            <g mask={url("mask")}>
              <path d={BOWL} fill={url("body")} />
              <path d={BOWL} fill={url("shade")} />
            </g>
            <path
              d={`M 188 ${RIM_Y} L 676 ${RIM_Y} L 676 372 L 188 372 Z`}
              fill={url("body")}
            />
            <g clipPath={url("bowl")}>
              {CAUSTICS.map(([cx, cy, rx, ryBand, angle, sec], index) => (
                <g
                  key={`caustic-${index}`}
                  className="oh-caustic"
                  style={vars({ "--oh-dur": `${sec}s` })}
                >
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={rx}
                    ry={ryBand}
                    transform={`rotate(${angle} ${cx} ${cy})`}
                    fill={url("caustic")}
                  />
                </g>
              ))}
              <g className="oh-glow" style={{ animationDuration: "2.6s" }}>
                <ellipse cx="370" cy="842" rx="70" ry="10" fill={url("floor-light")} />
                <ellipse cx="510" cy="848" rx="56" ry="8" fill={url("floor-light")} />
              </g>
            </g>

            {/* チップ。液越しにわずかに広がって見える。 */}
            <g
              transform={`translate(${DOME_CX} 0) scale(${MAGNIFY_X} 1) translate(${-DOME_CX} 0)`}
            >
              {chips.map((chip) => (
                <g
                  key={`in-${chip.key}`}
                  className={motion && chip.fresh ? "oh-fall" : undefined}
                  style={
                    motion && chip.fresh
                      ? vars({
                          "--oh-air": `${chip.air.toFixed(1)}px`,
                          "--oh-hit": `${chip.hit.toFixed(1)}px`,
                        })
                      : undefined
                  }
                >
                  <image
                    href={`/games/overheat-chicken/chip-${chip.player}.png`}
                    x={chip.cx - chip.radius}
                    y={chip.cy - chip.radius}
                    width={chip.radius * 2}
                    height={chip.radius * 2}
                    transform={`rotate(${chip.spin} ${chip.cx} ${chip.cy})`}
                  />
                </g>
              ))}
            </g>

            {/* 液の色をチップの上から重ね、沈んで見せる */}
            <path d={BOWL} fill={url("tint")} mask={url("mask")} />

            {motion ? (
              <g clipPath={url("bowl")}>
                {BUBBLES.map(([x, y, r, sec, delay], index) => (
                  <circle
                    key={`bubble-${index}`}
                    className="oh-bubble"
                    cx={x}
                    cy={y}
                    r={r}
                    fill="#fff6e0"
                    fillOpacity="0.28"
                    stroke="#fffaf0"
                    strokeOpacity="0.8"
                    strokeWidth="1"
                    style={vars({
                      "--oh-dur": `${sec}s`,
                      "--oh-delay": `${delay}s`,
                      "--oh-rise": `${(RIM_Y + 14 - y).toFixed(0)}px`,
                    })}
                  />
                ))}
              </g>
            ) : null}

            </svg>
          {over ? (
            <svg
              viewBox="0 0 864 1152"
              className="oh-spill pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden
            >
              <defs>
                <linearGradient
                  id={id("pool")}
                  x1="0"
                  y1="972"
                  x2="0"
                  y2="1020"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#7a3e12" stopOpacity="0.72" />
                  <stop offset="55%" stopColor="#b8691f" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#d9963f" stopOpacity="0.45" />
                </linearGradient>
                <radialGradient
                  id={id("poolglint")}
                  cx={sideX(178, spillSide)}
                  cy="1000"
                  r="1"
                  gradientTransform={`translate(${sideX(178, spillSide)} 1000) scale(70 9) translate(${-sideX(178, spillSide)} -1000)`}
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#fff8e8" stopOpacity="0.85" />
                  <stop offset="40%" stopColor="#f6d9a6" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#fff1d0" stopOpacity="0" />
                </radialGradient>
              </defs>
              <g
                className="oh-puddle"
                style={{ transformOrigin: spillSide < 0 ? "62% 20%" : "38% 20%" }}
              >
                <path d={spillPuddle(spillSide, state.visual.seed)} fill={url("pool")} />
                <path d={spillPuddle(spillSide, state.visual.seed)} fill={url("poolglint")} />
                <path
                  d={spillPuddle(spillSide, state.visual.seed)}
                  fill="none"
                  stroke="#ffe2b0"
                  strokeOpacity="0.4"
                  strokeWidth="1.4"
                />
              </g>
            </svg>
          ) : null}
          <Image
            src="/games/overheat-chicken/glass.png"
            alt=""
            fill
            sizes="(max-width: 640px) 340px, 400px"
            loading="eager"
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full select-none"
          />
          {/* ガラスの縁と厚みの光 */}
          <svg
            viewBox="0 0 864 1152"
            className={`pointer-events-none absolute inset-0 h-full w-full${over ? " oh-spill" : ""}`}
            aria-hidden
          >
            <defs>
              <linearGradient
                id={id("edge")}
                x1="0"
                y1="370"
                x2="0"
                y2="860"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#fff" stopOpacity="0" />
                <stop offset="20%" stopColor="#fff" stopOpacity="0.55" />
                <stop offset="70%" stopColor="#fff" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <radialGradient id={id("rim-glint")} cx="0.5" cy="0.5" r="0.5">
                <stop offset="0%" stopColor="#fff" stopOpacity="0.95" />
                <stop offset="30%" stopColor="#fff4dc" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#fff4dc" stopOpacity="0" />
              </radialGradient>
              {over ? (
                <>
                  <linearGradient
                    id={id("drip")}
                    x1="0"
                    y1="340"
                    x2="0"
                    y2="980"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#f6d39a" />
                    <stop offset="3%" stopColor="#e3a04a" />
                    <stop offset="14%" stopColor="#d4842c" />
                    <stop offset="100%" stopColor="#c77624" />
                  </linearGradient>
                  <linearGradient
                    id={id("drip-glint")}
                    x1="0"
                    y1="346"
                    x2="0"
                    y2="980"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#fff6e0" stopOpacity="0" />
                    <stop offset="6%" stopColor="#fff3d4" stopOpacity="0.75" />
                    <stop offset="24%" stopColor="#f6d7a4" stopOpacity="0.5" />
                    <stop offset="55%" stopColor="#e8c48a" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#fff1d0" stopOpacity="0" />
                  </linearGradient>
                  <filter
                    id={id("glintblur")}
                    x="-50%"
                    y="-20%"
                    width="200%"
                    height="140%"
                    colorInterpolationFilters="sRGB"
                  >
                    <feGaussianBlur stdDeviation="0.7" />
                  </filter>
                </>
              ) : null}
            </defs>
            {/* 水面は写真の縁より手前。奥の縁の暗い筋を隠し、手前の縁の光だけ重ねる。 */}
            <g clipPath={over ? undefined : url("above-rim")}>
              {/* 水面。チップが落ちるたびに揺れる。 */}
            <g key={`surface-${state.chips.length}`} className={motion && state.placed > 0 ? "oh-jolt" : undefined}>
              {ry < 8 && !over ? (
                <g>
                  <ellipse
                    cx={DOME_CX}
                    cy={RIM_Y - ry}
                    rx={(rimRight - rimLeft) / 2}
                    ry="4.5"
                    fill={url("sheen")}
                    opacity="0.55"
                  />
                  <line
                    x1={rimLeft}
                    y1={RIM_Y - ry}
                    x2={rimRight}
                    y2={RIM_Y - ry}
                    stroke="#fff6de"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                </g>
              ) : null}
              {ry > 0 ? (
                <g
                  clipPath={over ? url("meniscus") : undefined}
                  className={wobble ? "oh-wobble" : undefined}
                  style={
                    wobble
                      ? vars({
                          "--wobble-px": `${wobblePx}px`,
                          "--wobble-sec": `${wobbleSec}s`,
                        })
                      : undefined
                  }
                >
                  <ellipse cx={DOME_CX} cy={RIM_Y} rx={DOME_RX} ry={ry} fill={url("dome")} />
                  {ry >= 8 ? (
                    <>
                      <path
                        d={`M ${DOME_CX - DOME_RX} ${RIM_Y} A ${DOME_RX} ${ry} 0 0 1 ${DOME_CX + DOME_RX} ${RIM_Y}`}
                        fill="none"
                        stroke="#fff8e8"
                        strokeOpacity="0.55"
                        strokeWidth="2"
                      />
                      <ellipse
                        cx={DOME_CX - DOME_RX * 0.28}
                        cy={surface + Math.max(4, ry * 0.3)}
                        rx={DOME_RX * 0.42}
                        ry={Math.max(3, Math.min(12, ry * 0.24))}
                        fill={url("spec")}
                      />
                      <ellipse
                        cx={DOME_CX + DOME_RX * 0.42}
                        cy={surface + ry * 0.46}
                        rx={DOME_RX * 0.12}
                        ry={Math.max(2, Math.min(6, ry * 0.12))}
                        fill={url("spec")}
                        opacity="0.6"
                      />
                      <circle cx={DOME_CX - DOME_RX + 6} cy={RIM_Y - 3} r="9" fill={url("glint")} />
                      <circle cx={DOME_CX + DOME_RX - 6} cy={RIM_Y - 3} r="6" fill={url("glint")} opacity="0.8" />
                    </>
                  ) : null}
                </g>
              ) : null}
            </g>
            </g>
            {ry >= 8 && !over ? (
              <line
                x1={rimLeft - 8}
                y1={RIM_Y - 0.5}
                x2={rimRight + 8}
                y2={RIM_Y - 0.5}
                stroke="#fffaf0"
                strokeOpacity="0.5"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            ) : null}
            {/* 水面に落ちたしぶきと波紋 */}
            {motion
              ? chips
                  .filter((chip) => chip.fresh)
                  .map((chip) => (
                    <g
                      key={`splash-${chip.key}`}
                      style={vars({ "--oh-delay": hitDelay })}
                    >
                      {[0, 1].map((ring) => (
                        <ellipse
                          key={ring}
                          className="oh-ring"
                          cx={chip.seenX}
                          cy={chip.hitY}
                          rx={chip.radius * (1.2 + ring * 0.7)}
                          ry={chip.radius * (0.16 + ring * 0.08)}
                          fill="none"
                          stroke="#fff6e0"
                          strokeWidth={2.4 - ring * 0.8}
                          style={
                            ring
                              ? vars({ "--oh-delay": `${(FALL_SEC * HIT_AT + 0.14).toFixed(2)}s` })
                              : undefined
                          }
                        />
                      ))}
                      {DROPLETS.map(([dx, up, r], index) => (
                        <circle
                          key={`drop-${index}`}
                          className="oh-drop"
                          cx={chip.seenX + dx * 0.25}
                          cy={chip.hitY - 2}
                          r={r * (chip.radius / COIN_R)}
                          fill="#ffe3ae"
                          stroke="#fffaf0"
                          strokeWidth="0.8"
                          style={vars({
                            "--oh-dx": `${dx * (chip.radius / COIN_R)}px`,
                            "--oh-up": `${up * (chip.radius / COIN_R)}px`,
                          })}
                        />
                      ))}
                    </g>
                  ))
              : null}
            <path
              d={`M ${wallX(380, -1) + 16} 380 L ${wallX(850, -1) + 14} 850`}
              stroke={url("edge")}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d={`M ${wallX(380, 1) - 13} 380 L ${wallX(850, 1) - 12} 850`}
              stroke={url("edge")}
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.6"
            />
            <ellipse cx="206" cy="350" rx="20" ry="6" fill={url("rim-glint")} />
            <ellipse cx="626" cy="349" rx="12" ry="4" fill={url("rim-glint")} opacity="0.75" />
            <ellipse cx="300" cy="958" rx="26" ry="5" fill={url("rim-glint")} opacity="0.5" />
            {over
              ? RIVULETS.map((r, index) => {
                  const drip = rivulet(r, spillSide);
                  return (
                    <g
                      key={`rivulet-${index}`}
                      className="oh-run"
                      style={{
                        animationDelay: `${r.delay}s`,
                        animationDuration: `${(0.5 + (r.end - 345) / 650).toFixed(2)}s`,
                      }}
                    >
                      <path d={drip.body} fill={url("drip")} opacity="0.9" />
                      <path d={drip.glint} fill={url("drip-glint")} filter={url("glintblur")} />
                    </g>
                  );
                })
              : null}
          </svg>
        </div>
      </div>
      <p className="sr-only">{en ? "The water level and the overflow limit are never shown as numbers." : "水位と上限の数字は出しません。"}</p>
    </div>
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

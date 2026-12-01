"use client";

import Image from "next/image";
import type { CreatureType } from "@/lib/play/dejarik/board";

export const DEJARIK_TOKEN_SRC: Record<CreatureType, string> = {
  brute: "/games/dejarik/dejarik-brute-token.png",
  predator: "/games/dejarik/dejarik-predator-token.png",
  guardian: "/games/dejarik/dejarik-guardian-token.png",
  scout: "/games/dejarik/dejarik-scout-token.png",
};

/** プレイヤー色を盤上の土台向けにくすんだトーンへ */
export function mutedTokenBaseColor(fill: string): string {
  return `color-mix(in srgb, ${fill} 42%, #2c2826 58%)`;
}

type Props = {
  type: CreatureType;
  /** 盤面に対する回転（中心向き） */
  faceDeg: number;
  /** 円形土台（絵と同心） */
  baseColor: string;
  /** ホロ投影の見た目（ちらつき・走査線）。プレイ盤でだけ使う */
  holo?: boolean;
  /** ちらつきの位相（駒ごとにずらす・秒） */
  holoPhase?: number;
};

/** 円形土台の中心にクリーチャー絵を重ねる */
export function DejarikCreatureToken({
  type,
  faceDeg,
  baseColor,
  holo = false,
  holoPhase = 0,
}: Props) {
  const src = DEJARIK_TOKEN_SRC[type];
  const pedestal = mutedTokenBaseColor(baseColor);

  return (
    <div
      className={`relative h-full w-full${holo ? " dj-holo" : ""}`}
      style={{
        transform: `rotate(${faceDeg}deg)`,
        animationDelay: holo ? `${-holoPhase}s` : undefined,
      }}
    >
      <div
        className="absolute left-1/2 top-1/2 z-0 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          width: "54%",
          backgroundColor: pedestal,
          boxShadow:
            "inset 0 2px 5px rgb(255 255 255 / 0.12), inset 0 -3px 6px rgb(0 0 0 / 0.4), 0 1px 4px rgb(0 0 0 / 0.5)",
        }}
      />
      <Image
        src={src}
        alt=""
        width={1280}
        height={720}
        sizes="96px"
        loading="eager"
        draggable={false}
        className="pointer-events-none absolute left-1/2 top-1/2 z-[1] h-[132%] w-[132%] max-w-none -translate-x-1/2 -translate-y-1/2 object-contain"
        style={{
          filter: holo
            ? "drop-shadow(0 1px 2px rgb(0 0 0 / 0.45)) drop-shadow(0 0 3px rgb(103 232 249 / 0.35))"
            : "drop-shadow(0 1px 2px rgb(0 0 0 / 0.45))",
        }}
      />
      {holo ? (
        <div
          className="dj-scan pointer-events-none absolute left-1/2 top-1/2 z-[2] h-[132%] w-[132%] -translate-x-1/2 -translate-y-1/2"
          style={{
            WebkitMaskImage: `url(${src})`,
            maskImage: `url(${src})`,
            WebkitMaskSize: "contain",
            maskSize: "contain",
            WebkitMaskRepeat: "no-repeat",
            maskRepeat: "no-repeat",
            WebkitMaskPosition: "center",
            maskPosition: "center",
            backgroundImage:
              "repeating-linear-gradient(0deg, rgb(165 243 252 / 0.22) 0px, rgb(165 243 252 / 0.22) 1px, transparent 1px, transparent 3px), linear-gradient(180deg, transparent 0%, rgb(236 254 255 / 0.32) 48%, transparent 56%)",
            backgroundSize: "100% 12px, 100% 60%",
            backgroundRepeat: "repeat, no-repeat",
            animationDelay: `${-holoPhase * 0.7}s`,
            mixBlendMode: "screen",
            animationDuration: "2.8s",
          }}
          aria-hidden
        />
      ) : null}
    </div>
  );
}

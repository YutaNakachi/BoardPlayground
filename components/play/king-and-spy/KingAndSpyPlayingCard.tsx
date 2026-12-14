"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import Image from "next/image";
import { CARD_KIND_LABEL } from "@/lib/play/king-and-spy/labels";
import type { KingAndSpyCard } from "@/lib/play/king-and-spy/types";
import {
  KING_AND_SPY_CARD_BACK,
  kingAndSpyCardFaceSrc,
} from "@/lib/play/king-and-spy/card-art";

type Props = {
  card?: KingAndSpyCard | null;
  faceDown?: boolean;
  flipped?: boolean;
  size?: "hand" | "field" | "discard";
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
};

const SIZE_CLASS = {
  hand: "h-[6.25rem] w-[4.4rem] sm:h-[7.5rem] sm:w-[5.25rem]",
  field: "h-[8rem] w-[5.6rem] sm:h-[9.5rem] sm:w-[6.75rem]",
  discard: "h-[4rem] w-[2.8rem] sm:h-[4.5rem] sm:w-[3.15rem]",
} as const;

export function KingAndSpyPlayingCard({
  card,
  faceDown = false,
  flipped = true,
  size = "hand",
  onClick,
  selected,
  disabled,
  ariaLabel,
}: Props) {
  const en = useEnglish();
  const showFace = Boolean(flipped && !faceDown && card);
  const faceSrc = card ? kingAndSpyCardFaceSrc(card.kind) : kingAndSpyCardFaceSrc("citizen");
  const kindLabel = card ? en ? englishLabel(CARD_KIND_LABEL[card.kind]) : CARD_KIND_LABEL[card.kind] : (en ? "Card" : "カード");

  const inner = (
    <div
      className={`relative ${SIZE_CLASS[size]} [perspective:1000px]`}
      style={{ transformStyle: "preserve-3d" }}
    >
      <div
        className={`relative h-full w-full transition-transform duration-700 ease-in-out ${
          showFace ? "[transform:rotateY(180deg)]" : ""
        }`}
        style={{ transformStyle: "preserve-3d" }}
      >
        <div
          className="absolute inset-0 overflow-hidden rounded-xl border-2 border-indigo-500/40 shadow-lg shadow-black/50"
          style={{ backfaceVisibility: "hidden" }}
        >
          <Image
            src={KING_AND_SPY_CARD_BACK}
            alt=""
            fill
            className="object-cover object-center scale-[1.12]"
            sizes="120px"
            priority={size === "field"}
          />
        </div>
        <div
          className="absolute inset-0 overflow-hidden rounded-xl border-2 border-amber-500/30 shadow-lg shadow-black/50"
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
          }}
        >
          <Image
            src={faceSrc}
            alt={showFace ? kindLabel : ""}
            fill
            className="object-cover object-center scale-[1.12]"
            sizes="120px"
          />
          {en && showFace && <span className="absolute inset-x-0 bottom-0 bg-surface-base/90 text-center text-xs font-bold text-fg">{kindLabel}</span>}
        </div>
      </div>
    </div>
  );

  if (onClick && !disabled) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel ?? (en ? kindLabel : `${kindLabel}のカード`)}
        className={`rounded-xl transition-[transform,box-shadow] duration-200 ease-out hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hover motion-reduce:transition-none ${
          selected
            ? "-translate-y-3 ring-2 ring-indigo-400 ring-offset-2 ring-offset-slate-950 shadow-[0_14px_28px_-8px_rgba(129,140,248,0.75)]"
            : ""
        }`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div
      className={selected ? "rounded-xl ring-2 ring-indigo-400" : undefined}
      aria-label={ariaLabel}
    >
      {inner}
    </div>
  );
}

export function KingAndSpyCardBackPlaceholder({ size = "field" }: { size?: "field" }) {
  const en = useEnglish();
  return (
    <KingAndSpyPlayingCard faceDown flipped={false} size={size} ariaLabel={en ? "Face-down card" : "裏向きのカード"} />
  );
}

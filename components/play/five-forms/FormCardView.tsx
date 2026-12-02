"use client";

import { displayedFormOffsets, getFormCard, type FormCardId, type Player } from "@/lib/play/five-forms";

type Props = {
  cardId: FormCardId;
  player: Player;
  boardFlipped: boolean;
  selected?: boolean;
  disabled?: boolean;
  dimmed?: boolean;
  /** 奥の手札では札名を相手側に向ける */
  flipped?: boolean;
  /** 交換演出中に実体を隠す */
  ghost?: boolean;
  label?: string;
  onClick?: () => void;
  className?: string;
};

const GRID = 5;
const CENTER = 2;

/** 和紙風の生成り＋薄い繊維テクスチャ（CSS のみ） */
const WASHI_BG =
  "bg-[linear-gradient(165deg,#f4ebe0_0%,#ebe0d2_42%,#e4d7c6_100%),repeating-linear-gradient(118deg,rgba(120,90,60,0.045)_0_1px,transparent_1px_7px),repeating-linear-gradient(12deg,rgba(90,70,50,0.03)_0_1px,transparent_1px_11px)]";

export function FormCardView({
  cardId,
  player,
  boardFlipped,
  selected = false,
  disabled = false,
  dimmed = false,
  flipped = false,
  ghost = false,
  label,
  onClick,
  className = "",
}: Props) {
  const card = getFormCard(cardId);
  const marks = new Set<string>();
  for (const { dx, dy } of displayedFormOffsets(cardId, player, boardFlipped)) {
    const col = CENTER + dx;
    const row = CENTER + dy;
    if (row >= 0 && row < GRID && col >= 0 && col < GRID) {
      marks.add(`${row}-${col}`);
    }
  }

  const interactive = Boolean(onClick) && !disabled;
  const Tag = interactive ? "button" : "div";

  return (
    <Tag
      type={interactive ? "button" : undefined}
      disabled={interactive ? disabled : undefined}
      onClick={interactive ? onClick : undefined}
      aria-pressed={interactive ? selected : undefined}
      aria-label={label ?? `型札「${card.name}」`}
      className={[
        // 375px で 72px 以上・1280px で 96px 以上
        "relative flex w-[4.5rem] items-center gap-0.5 rounded-lg border-2 px-1 py-1 sm:w-24 sm:gap-1.5 sm:px-2 sm:py-2",
        WASHI_BG,
        "text-board-ink shadow-[0_2px_6px_rgba(40,24,8,0.28),inset_0_1px_0_rgba(255,255,255,0.55)]",
        "transition-[transform,box-shadow,border-color,opacity] duration-200 ease-out motion-reduce:transition-none",
        selected
          ? "-translate-y-1.5 border-accent shadow-[0_10px_22px_-6px_rgba(255,92,138,0.55),0_0_0_1px_rgba(255,92,138,0.45),inset_0_1px_0_rgba(255,255,255,0.6)] ring-2 ring-accent/70 sm:-translate-y-2"
          : "border-[#c4b49a]/90",
        dimmed ? "opacity-55" : "",
        ghost ? "opacity-0" : "",
        flipped ? "flex-col-reverse" : "flex-col",
        interactive
          ? "min-h-11 cursor-pointer hover:-translate-y-0.5 hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span
        className={`font-serif text-lg font-black leading-none tracking-wide text-[#3b2a1a] sm:text-2xl ${flipped ? "rotate-180" : ""}`}
        style={{ textShadow: "0 1px 0 rgba(255,255,255,0.35)" }}
      >
        {card.name}
      </span>
      <div
        className="grid aspect-square w-full grid-cols-5 gap-px rounded-sm border border-[#b7a48a]/70 bg-[#cfc0a8]/55 p-px"
        aria-hidden
      >
        {Array.from({ length: GRID * GRID }, (_, index) => {
          const row = Math.floor(index / GRID);
          const col = index % GRID;
          const center = row === CENTER && col === CENTER;
          const marked = marks.has(`${row}-${col}`);
          return (
            <span
              key={index}
              className={[
                "relative grid aspect-square place-items-center rounded-[1px]",
                center ? "bg-[#5c4030]" : "bg-[#efe6d8]/90",
              ].join(" ")}
            >
              {marked ? (
                <span className="block size-[62%] rounded-full bg-accent shadow-[0_0_0_1px_rgba(255,92,138,0.35)]" />
              ) : null}
            </span>
          );
        })}
      </div>
    </Tag>
  );
}

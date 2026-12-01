"use client";

import { getFormCard, type FormCardId, type Player } from "@/lib/play/five-forms";

type Props = {
  cardId: FormCardId;
  /** 表示向き。後手の手札は反転した型で見せる */
  viewer: Player;
  selected?: boolean;
  disabled?: boolean;
  dimmed?: boolean;
  label?: string;
  onClick?: () => void;
  className?: string;
};

const GRID = 5;
const CENTER = 2;

export function FormCardView({
  cardId,
  viewer,
  selected = false,
  disabled = false,
  dimmed = false,
  label,
  onClick,
  className = "",
}: Props) {
  const card = getFormCard(cardId);
  const marks = new Set<string>();
  for (const move of card.moves) {
    const dx = viewer === 0 ? move.dx : -move.dx;
    const dy = viewer === 0 ? move.dy : -move.dy;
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
        "relative flex w-[4.75rem] flex-col items-center gap-1 rounded-lg border p-1.5 sm:w-[5.25rem] sm:p-2",
        "bg-surface-overlay/90 transition motion-reduce:transition-none",
        selected
          ? "border-amber-300 ring-2 ring-amber-300/80 shadow-[0_0_14px_rgba(252,211,77,0.45)]"
          : "border-surface-border",
        dimmed ? "opacity-55" : "",
        interactive ? "min-h-11 hover:border-fg-subtle/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="font-serif text-lg font-bold leading-none text-fg sm:text-xl">{card.name}</span>
      <div
        className="grid aspect-square w-full grid-cols-5 gap-px rounded-sm bg-board-line/50 p-px"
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
                "aspect-square rounded-[2px]",
                center
                  ? "bg-accent-strong"
                  : marked
                    ? "bg-lime-300/90"
                    : "bg-board-kaya/80",
              ].join(" ")}
            />
          );
        })}
      </div>
    </Tag>
  );
}

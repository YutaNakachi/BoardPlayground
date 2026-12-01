import { SUIT_FACE_COLOR, SUIT_SYMBOL, type PlayingCard } from "@/lib/play/cards";

/**
 * ソリティア系で使うトランプ1枚の見た目。幅は親（列）に合わせて伸縮し、高さは 5:7。
 * 列に重ねるときは fanMarginTop で「上のカードが見える量」をカード幅の比率で指定する
 * （margin の % は親の幅基準なので、画面幅が変わっても重なり方が崩れない）。
 */
const CARD_ASPECT = 7 / 5;

const CARD_BASE =
  "relative block aspect-[5/7] w-full overflow-hidden rounded-md sm:rounded-lg";

export function fanMarginTop(visibleRatio: number): string {
  return `${-(CARD_ASPECT - visibleRatio) * 100}%`;
}

function stateRing(selected?: boolean, target?: boolean): string {
  if (selected) return "ring-2 ring-amber-300 shadow-[0_0_12px_rgba(252,211,77,0.55)]";
  if (target) return "ring-2 ring-lime-300";
  return "ring-1 ring-black/25";
}

type FaceProps = {
  card: PlayingCard;
  selected?: boolean;
  target?: boolean;
  /** 狭い画面では隅のマークを省いて数字だけにする（1スートのゲーム向け） */
  rankOnlyOnMobile?: boolean;
};

export function CardFace({ card, selected, target, rankOnlyOnMobile }: FaceProps) {
  const color = SUIT_FACE_COLOR[card.suit];
  const symbol = SUIT_SYMBOL[card.suit];
  return (
    <span
      className={`${CARD_BASE} bg-gradient-to-b from-white to-stone-100 shadow-[0_2px_4px_rgba(0,0,0,0.35)] ${stateRing(selected, target)}`}
    >
      <span
        className={`absolute left-[6%] top-[3%] flex items-baseline gap-px font-display text-[10px] font-extrabold leading-none tracking-tighter sm:text-sm ${color}`}
      >
        {card.rank}
        <span className={rankOnlyOnMobile ? "hidden sm:inline" : undefined}>{symbol}</span>
      </span>
      <span
        aria-hidden
        className={`absolute inset-x-0 bottom-[12%] text-center text-base leading-none sm:text-3xl ${color}`}
      >
        {symbol}
      </span>
    </span>
  );
}

export function CardBack({ selected }: { selected?: boolean }) {
  return (
    <span
      className={`${CARD_BASE} bg-gradient-to-br from-indigo-500 via-indigo-700 to-indigo-900 shadow-[0_2px_4px_rgba(0,0,0,0.35)] ${stateRing(selected, false)}`}
    >
      <span className="absolute inset-[8%] rounded-sm border border-white/25 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.10)_0_3px,transparent_3px_7px)] sm:rounded" />
    </span>
  );
}

/** 空き場所（組札・空列・山札切れ）。label は中央に薄く出す */
export function CardSlot({ label, target }: { label?: string; target?: boolean }) {
  return (
    <span
      className={`${CARD_BASE} flex items-center justify-center border border-dashed border-white/30 bg-black/15 text-lg text-white/50 sm:text-2xl ${
        target ? "ring-2 ring-lime-300" : ""
      }`}
    >
      {label}
    </span>
  );
}

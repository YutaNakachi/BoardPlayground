import type { CSSProperties, ReactNode } from "react";
import { SUIT_FACE_COLOR, SUIT_SYMBOL, isBlackSuit, type PlayingCard } from "@/lib/play/cards";

/**
 * ソリティア系で使うトランプ1枚の見た目。幅は親（列）に合わせて伸縮し、高さは 5:7。
 * 文字はカード幅基準（cqw）なので、スマホの細い列でもPCの大きい列でも同じ比率で見える。
 * 列に重ねるときは fanMarginTop で「上のカードが見える量」をカード幅の比率で指定する
 * （margin の % は親の幅基準なので、画面幅が変わっても重なり方が崩れない）。
 */
const CARD_ASPECT = 7 / 5;

const CARD_BASE =
  "relative block aspect-[5/7] w-full overflow-hidden rounded-[9%/6.5%] transition-[transform,box-shadow] duration-150 motion-reduce:transition-none";

const CONTAINER: CSSProperties = { containerType: "inline-size" };

export function fanMarginTop(visibleRatio: number): string {
  return `${-(CARD_ASPECT - visibleRatio) * 100}%`;
}

function stateClass(selected?: boolean, target?: boolean): string {
  if (selected)
    return "-translate-y-[3%] ring-2 ring-amber-300 shadow-[0_0_0_1px_rgba(0,0,0,0.3),0_0_16px_rgba(252,211,77,0.65)]";
  if (target) return "ring-2 ring-lime-300 shadow-[0_0_14px_rgba(190,242,100,0.55)]";
  return "ring-1 ring-black/30 shadow-[0_1px_0_rgba(255,255,255,0.6)_inset,0_3px_6px_rgba(0,0,0,0.45)]";
}

type FaceProps = {
  card: PlayingCard;
  selected?: boolean;
  target?: boolean;
  /** 隅の数字の大きさ（カード幅に対する %）。列が細いゲームは大きめにする */
  indexSize?: number;
  /** 置かれたとき（移動・めくり）に小さく着地する動き */
  animate?: boolean;
};

const COURT: Record<string, string> = { J: "J", Q: "Q", K: "K" };

export function CardFace({ card, selected, target, indexSize = 24, animate = true }: FaceProps) {
  const color = SUIT_FACE_COLOR[card.suit];
  const symbol = SUIT_SYMBOL[card.suit];
  const court = COURT[card.rank];
  const red = !isBlackSuit(card.suit);
  let center: ReactNode;
  if (court) {
    center = (
      <span
        className={`absolute inset-x-[16%] bottom-[9%] top-[30%] flex flex-col items-center justify-center rounded-[10%] border-2 ${
          red
            ? "border-rose-300 bg-gradient-to-b from-rose-50 to-rose-200"
            : "border-indigo-300 bg-gradient-to-b from-indigo-50 to-indigo-200"
        }`}
      >
        <span className={`font-display font-extrabold leading-none ${color}`} style={{ fontSize: "34cqw" }}>
          {court}
        </span>
        <span className={`leading-none ${color}`} style={{ fontSize: "20cqw" }}>
          {symbol}
        </span>
      </span>
    );
  } else if (card.rank === "A") {
    center = (
      <span
        className={`absolute inset-x-0 bottom-[12%] text-center leading-none drop-shadow-[0_2px_1px_rgba(0,0,0,0.2)] ${color}`}
        style={{ fontSize: "62cqw" }}
      >
        {symbol}
      </span>
    );
  } else {
    center = (
      <span className={`absolute inset-x-0 bottom-[16%] text-center leading-none ${color}`} style={{ fontSize: "44cqw" }}>
        {symbol}
      </span>
    );
  }
  return (
    <span
      style={CONTAINER}
      className={`${CARD_BASE} bg-gradient-to-br from-white via-stone-50 to-stone-200 ${stateClass(selected, target)} ${
        animate ? "animate-card-land motion-reduce:animate-none" : ""
      }`}
    >
      <span
        className={`absolute left-[7%] top-[3%] flex items-baseline font-display font-extrabold leading-none tracking-tighter ${color}`}
        style={{ fontSize: `${indexSize}cqw` }}
      >
        {card.rank}
        <span style={{ fontSize: "0.8em" }}>{symbol}</span>
      </span>
      {center}
    </span>
  );
}

export function CardBack({ selected }: { selected?: boolean }) {
  return (
    <span
      style={CONTAINER}
      className={`${CARD_BASE} bg-gradient-to-br from-accent-strong via-fuchsia-800 to-indigo-900 ${stateClass(selected, false)}`}
    >
      <span className="absolute inset-[7%] rounded-[8%/6%] border border-white/35 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.13)_0_2px,transparent_2px_8px),repeating-linear-gradient(-45deg,rgba(255,255,255,0.13)_0_2px,transparent_2px_8px)]" />
      <span className="absolute left-1/2 top-1/2 h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[15%] border border-white/50 bg-white/15" />
    </span>
  );
}

/** 空き場所（組札・空列・山札切れ）。label は中央に薄く出す */
export function CardSlot({ label, target }: { label?: string; target?: boolean }) {
  return (
    <span
      style={CONTAINER}
      className={`${CARD_BASE} flex items-center justify-center border-2 border-dashed border-white/25 bg-black/20 text-white/45 ${
        target ? "ring-2 ring-lime-300 shadow-[0_0_14px_rgba(190,242,100,0.55)]" : ""
      }`}
    >
      <span className="font-display font-extrabold leading-none" style={{ fontSize: "40cqw" }}>
        {label}
      </span>
    </span>
  );
}

/** フェルト盤の上に重ねる光と質感（盤の中の最初の子として置く） */
export function FeltSheen() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(ellipse_at_50%_-10%,rgba(255,255,255,0.16),transparent_55%),radial-gradient(ellipse_at_50%_120%,rgba(0,0,0,0.45),transparent_60%),repeating-radial-gradient(circle_at_30%_40%,rgba(255,255,255,0.025)_0_1px,transparent_1px_3px)]"
    />
  );
}

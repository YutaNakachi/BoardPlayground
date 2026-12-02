"use client";

import type { PieceKind, Player } from "@/lib/play/five-forms";

/** はさみ将棋と同じ五角形の将棋駒シルエット */
export const FIVE_FORMS_PIECE_SHAPE =
  "[clip-path:polygon(50%_0,84%_14%,100%_100%,0_100%,16%_14%)]";

const RIM: Record<Player, string> = {
  0: "bg-sky-500",
  1: "bg-accent",
};

type Props = {
  player: Player;
  kind: PieceKind;
  /** 盤上の比率（師範はやや大きく） */
  className?: string;
  /** 動かせる駒のうっすら光り */
  glow?: boolean;
};

export function FiveFormsPiece({ player, kind, className = "", glow = false }: Props) {
  const master = kind === "master";
  return (
    <span
      aria-hidden
      className={[
        "pointer-events-none relative drop-shadow-sm",
        master ? "h-[88%] w-[82%]" : "h-[78%] w-[72%]",
        glow
          ? "drop-shadow-[0_0_6px_rgba(125,211,252,0.9)] drop-shadow-[0_0_12px_rgba(56,189,248,0.45)] motion-reduce:drop-shadow-none"
          : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {/* 縁取り色で先手（青）／後手（ピンク）を区別。師範は金の外枠 */}
      <span
        className={[
          "absolute inset-0 grid place-items-center",
          FIVE_FORMS_PIECE_SHAPE,
          master ? "bg-amber-300" : RIM[player],
          player === 1 ? "rotate-180" : "",
        ].join(" ")}
      >
        <span
          className={[
            "absolute grid place-items-center",
            FIVE_FORMS_PIECE_SHAPE,
            RIM[player],
            master ? "inset-[2.5px]" : "inset-[1.5px]",
          ].join(" ")}
        >
          <span
            className={`absolute inset-px bg-gradient-to-br from-board-kaya-hi to-board-kaya-hi-dark ${FIVE_FORMS_PIECE_SHAPE}`}
          />
          <span
            className={[
              "relative translate-y-[12%] font-serif font-bold leading-none text-board-ink",
              master ? "text-base sm:text-lg" : "text-sm sm:text-base",
            ].join(" ")}
          >
            {master ? "師" : "弟"}
          </span>
        </span>
      </span>
    </span>
  );
}

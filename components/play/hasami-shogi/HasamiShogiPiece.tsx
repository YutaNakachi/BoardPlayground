import type { Player } from "@/lib/play/hasami-shogi";

const PIECE_SHAPE = "[clip-path:polygon(50%_0,84%_14%,100%_100%,0_100%,16%_14%)]";

/** 駒の見た目。盤・演出・記事の図で共通。親に relative と大きさを付けて使う */
export function HasamiShogiPiece({ player, label }: { player: Player; label?: string }) {
  return (
    <span className={`absolute inset-0 grid place-items-center bg-board-line ${PIECE_SHAPE} ${player === 1 ? "rotate-180" : ""}`}>
      <span className={`absolute inset-px bg-gradient-to-br from-board-kaya-hi to-board-kaya-hi-dark ${PIECE_SHAPE}`} />
      <span className="relative translate-y-[12%] font-serif text-base font-bold leading-none text-board-ink sm:text-xl">
        {label ?? (player === 0 ? "歩" : "と")}
      </span>
    </span>
  );
}

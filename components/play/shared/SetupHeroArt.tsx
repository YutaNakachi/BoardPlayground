"use client";

import Image from "next/image";
import { useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { showFullCatalogCover, UNLISTED_CATALOG_COVERS } from "@/lib/catalog-cover";
import { getRegisteredGameBySlug } from "@/lib/games";

/**
 * 準備画面の上部に出すカードアート（public/games/{slug}/catalog-cover.webp）。
 * 掲載中のゲームと、カバー画像を追加済みの未掲載ゲームが対象。画像を読み込めないときは何も出さない。
 * 幅はカードいっぱいに広げ、高さは固定（aspect-ratio と max-h の併用だと幅が縮んで左に寄るため）。
 */
export function SetupHeroArt() {
  const { gameSlug } = usePlayPage();
  const [failed, setFailed] = useState(false);
  const game = gameSlug ? getRegisteredGameBySlug(gameSlug) : undefined;
  if (failed || !game || (!game.listed && !UNLISTED_CATALOG_COVERS.has(game.slug))) return null;
  const showFullBoard = showFullCatalogCover(game.slug);

  return (
    <div className="relative -mx-5 -mt-5 mb-5 h-36 self-stretch overflow-hidden sm:-mx-8 sm:-mt-8 sm:mb-6 sm:h-52" aria-hidden>
      <Image
        src={`/games/${game.slug}/catalog-cover.webp`}
        alt=""
        fill
        priority
        sizes="(min-width: 768px) 42rem, 100vw"
        className={showFullBoard ? "bg-surface-base object-contain" : "object-cover"}
        onError={() => setFailed(true)}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-surface-raised via-surface-raised/30 to-transparent" />
    </div>
  );
}

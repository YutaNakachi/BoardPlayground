"use client";

import Image from "next/image";
import Link from "@/components/AppLink";
import { getGameCatalogCover } from "@/components/game-art/GameCardArt";
import { useJstToday } from "@/hooks/useJstToday";
import type { GameMeta } from "@/lib/games";
import { getHomeRecommendations } from "@/lib/home-recommendation";

export function HomeDailyRecommendations({ games, builtOn }: {
  games: readonly GameMeta[];
  builtOn: string;
}) {
  const recommendations = getHomeRecommendations(games, useJstToday(builtOn));
  if (recommendations.length === 0) return null;

  return (
    <section aria-labelledby="daily-recommendation-heading" className="mb-6 sm:mb-8">
      <h2 id="daily-recommendation-heading" className="mb-2 font-display text-lg font-extrabold sm:text-xl">
        今日のおすすめ
      </h2>
      <div className="grid gap-2 lg:grid-cols-3 lg:gap-3">
        {recommendations.map(({ label, game, reason }) => {
          const cover = getGameCatalogCover(game.slug);
          return (
            <article
              key={game.slug}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-2xl border border-surface-border bg-surface-raised p-2.5 lg:gap-y-2 lg:p-3"
            >
              {cover ? (
                <div className="relative col-start-1 row-start-1 size-11 overflow-hidden rounded-lg lg:size-14">
                  <Image src={cover} alt="" fill sizes="(min-width: 1024px) 56px, 44px" className="object-cover" />
                </div>
              ) : null}
              <div className="col-start-2 row-start-1 min-w-0 lg:col-span-2">
                <p className="text-xs">
                  <span className="font-semibold text-accent">{label}</span>
                  <span className="text-fg-muted"> · 約{game.durationMinutes}分</span>
                </p>
                <h3 className="mt-0.5 font-display text-sm font-bold leading-snug text-fg lg:text-base">
                  {game.title}
                </h3>
              </div>
              <p className="hidden text-xs leading-relaxed text-fg-muted lg:col-span-2 lg:col-start-1 lg:row-start-2 lg:block">
                {reason}
              </p>
              <Link
                href={`/play/${game.slug}`}
                className="btn-secondary col-start-3 row-start-1 min-h-11 min-w-11 px-2.5 text-sm lg:row-start-2 lg:px-3.5"
                aria-label={`${game.title}を無料で遊ぶ`}
              >
                遊ぶ
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}

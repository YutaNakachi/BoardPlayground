"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { getGameCatalogCover } from "@/components/game-art/GameCardArt";
import { GameRulesOnlineBadge } from "@/components/GameRulesOnlineBadge";
import { CpuBadge } from "@/components/ui/Badge";
import { selectableClass } from "@/lib/chip-styles";
import type { mindGamePicks } from "@/lib/mind-games";

export function MindGameFeature({ picks }: { picks: ReturnType<typeof mindGamePicks> }) {
  const [selected, setSelected] = useState(0);
  if (!picks.length) return null;
  return (
    <section aria-label="駆け引きから選ぶ" className="mb-12">
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="どんな駆け引きが好き？">
        {picks.map(({ slug, theme }, i) => (
          <button
            key={slug}
            type="button"
            aria-pressed={i === selected}
            aria-controls={`scene-${slug}`}
            onClick={() => setSelected(i)}
            className={`min-h-11 rounded-full px-3 text-sm sm:px-5 ${selectableClass(i === selected)}`}
          >
            {theme}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {picks.map(({ slug, game, question, scene }, i) => {
          const cover = getGameCatalogCover(slug);
          return (
            <article key={slug} id={`scene-${slug}`} hidden={selected !== i}>
              <div className="overflow-hidden rounded-2xl border border-surface-border bg-surface-raised lg:grid lg:grid-cols-2">
                <div className="relative aspect-[2/1] bg-surface-overlay sm:aspect-[5/2] lg:aspect-auto lg:min-h-80">
                  {cover && <Image src={cover} fill priority={i === 0} alt="" sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-surface-base via-surface-base/80 to-transparent px-5 pb-4 pt-12 sm:px-8 sm:pb-6">
                    <p className="text-sm font-semibold text-accent">
                      {slug === "limited-element" ? "2人対戦・4人（自分＋CPU3人）" : `${game.players}人`} · 約{game.durationMinutes}分
                    </p>
                    <h2 className="mt-1 font-display text-xl font-extrabold sm:text-3xl">{game.title}</h2>
                  </div>
                </div>
                <div className="flex flex-col justify-center p-5 sm:p-8 lg:p-10">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-fg-muted">
                    <span>同じ端末で{slug === "number-read" ? game.players : "2"}人</span>
                    {game.cpu && <CpuBadge />}
                    <GameRulesOnlineBadge slug={slug} />
                  </div>
                  <h3 className="text-balance font-display text-xl font-bold leading-snug sm:text-2xl">{question}</h3>
                  <p className="mt-3 max-w-prose leading-7 text-fg-muted">{scene}</p>
                  <div className="mt-6 flex gap-3">
                    <Link href={`/play/${slug}`} aria-label={`${game.title}を無料で遊ぶ`} className="btn-primary btn-md min-h-11 flex-1">無料で遊ぶ</Link>
                    <Link href={`/games/${slug}`} aria-label={`${game.title}のルールを見る`} className="btn-secondary btn-md min-h-11">ルールを見る</Link>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

"use client";

import Image from "next/image";
import Link from "@/components/AppLink";
import { useState } from "react";
import { getGameCatalogCover } from "@/components/game-art/GameCardArt";
import { GameRulesOnlineBadge } from "@/components/GameRulesOnlineBadge";
import { Badge, CpuBadge } from "@/components/ui/Badge";
import { useEnglish } from "@/hooks/useEnglish";
import { hasEnglishGame } from "@/lib/i18n";
import { gameCopy } from "@/lib/i18n/en";
import { isOnlineGame } from "@/lib/online/types";
import { selectableClass } from "@/lib/chip-styles";
import type { mindGamePicks } from "@/lib/mind-games";

export function MindGameFeature({ picks }: { picks: ReturnType<typeof mindGamePicks> }) {
  const en = useEnglish();
  const [selected, setSelected] = useState(0);
  const shown = en ? picks.filter(({ slug }) => hasEnglishGame(slug)) : picks;
  if (!shown.length) return null;
  return (
    <section aria-label={en ? "Choose by the kind of mind game" : "駆け引きから選ぶ"} className="mb-12">
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={en ? "What kind of mind game do you like?" : "どんな駆け引きが好き？"}>
        {shown.map(({ slug, theme, themeEn }, i) => (
          <button
            key={slug}
            type="button"
            aria-pressed={i === selected}
            aria-controls={`scene-${slug}`}
            onClick={() => setSelected(i)}
            className={`min-h-11 rounded-full px-3 text-sm sm:px-5 ${selectableClass(i === selected)}`}
          >
            {en ? themeEn : theme}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {shown.map(({ slug, game, question, scene, questionEn, sceneEn }, i) => {
          const cover = getGameCatalogCover(slug);
          const title = en ? gameCopy[slug]?.[0] ?? game.title : game.title;
          const prefix = en ? "/en" : "";
          return (
            <article key={slug} id={`scene-${slug}`} hidden={selected !== i}>
              <div className="overflow-hidden rounded-2xl border border-surface-border bg-surface-raised lg:grid lg:grid-cols-2">
                <div className="relative aspect-[2/1] bg-surface-overlay sm:aspect-[5/2] lg:aspect-auto lg:min-h-80">
                  {cover && <Image src={cover} fill priority={i === 0} alt="" sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-surface-base via-surface-base/80 to-transparent px-5 pb-4 pt-12 sm:px-8 sm:pb-6">
                    <p className="text-sm font-semibold text-accent">
                      {en
                        ? `${slug === "limited-element" ? "2 players, or 4 with CPUs" : `${game.players.replace("〜", "–")} players`} · About ${game.durationMinutes} min`
                        : `${slug === "limited-element" ? "2人対戦・4人（自分＋CPU3人）" : `${game.players}人`} · 約${game.durationMinutes}分`}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-extrabold sm:text-3xl">{title}</h2>
                  </div>
                </div>
                <div className="flex flex-col justify-center p-5 sm:p-8 lg:p-10">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-fg-muted">
                    <span>{en ? `${slug === "number-read" ? game.players.replace("〜", "–") : "2"} players on one device` : `同じ端末で${slug === "number-read" ? game.players : "2"}人`}</span>
                    {en ? (
                      <>
                        {game.cpu && <Badge variant="cpu">vs CPU</Badge>}
                        {isOnlineGame(slug) && <Badge variant="online">Online</Badge>}
                      </>
                    ) : (
                      <>
                        {game.cpu && <CpuBadge />}
                        <GameRulesOnlineBadge slug={slug} />
                      </>
                    )}
                  </div>
                  <h3 className="text-balance font-display text-xl font-bold leading-snug sm:text-2xl">{en ? questionEn : question}</h3>
                  <p className="mt-3 max-w-prose leading-7 text-fg-muted">{en ? sceneEn : scene}</p>
                  <div className="mt-6 flex gap-3">
                    <Link href={`${prefix}/play/${slug}`} aria-label={en ? `Play ${title} free` : `${title}を無料で遊ぶ`} className="btn-primary btn-md min-h-11 flex-1">{en ? "Play free" : "無料で遊ぶ"}</Link>
                    <Link href={`${prefix}/games/${slug}`} aria-label={en ? `${title} rules` : `${title}のルールを見る`} className="btn-secondary btn-md min-h-11">{en ? "Rules" : "ルールを見る"}</Link>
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

"use client";

import Link from "next/link";
import { GameCardArt } from "@/components/game-art/GameCardArt";
import { GameMetaIndicators } from "@/components/GameMetaIndicators";
import { CpuBadge, OnlineBadge } from "@/components/ui/Badge";
import { OriginChip } from "@/components/OriginChip";
import { PlayCountIndicator } from "@/components/PlayCountIndicator";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { TAG_CHIP_CLASS } from "@/lib/chip-styles";
import type { GameMeta } from "@/lib/games";
import { isOnlineGame } from "@/lib/online/types";

type Props = {
  game: GameMeta;
  initialPlayCount?: number;
};

export function GameCard({ game, initialPlayCount }: Props) {
  const { getCount, statsEnabled, onlineEnabled } = usePlayStats();
  const clientCount = getCount(game.slug);
  const playCount = clientCount ?? initialPlayCount ?? 0;
  const statsVisible = statsEnabled || initialPlayCount != null;
  const showPlayCount = statsVisible && playCount > 0;
  const showOnline = onlineEnabled && isOnlineGame(game.slug);
  const showCpu = game.cpu;
  const playable = game.status === "playable";
  const playHref = playable ? `/play/${game.slug}` : `/games/${game.slug}`;
  /** カード上のチップは系統 + 先頭タグの最大2つ */
  const primaryTag = game.tags[0];

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-raised transition duration-300 hover:border-accent/40 hover:shadow-lg hover:shadow-accent/10">
      <div className="pointer-events-none">
        <GameCardArt game={game} />
      </div>

      {showOnline || showCpu ? (
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col items-start gap-1.5 sm:gap-1">
          {showOnline ? <OnlineBadge className="backdrop-blur-sm" /> : null}
          {showCpu ? <CpuBadge className="backdrop-blur-sm" /> : null}
        </div>
      ) : null}

      <Link
        href={`/games/${game.slug}`}
        className="pointer-events-auto absolute right-2 top-2 z-20 inline-flex min-h-11 items-center rounded-full border border-white/20 bg-black/55 px-4 text-sm text-fg backdrop-blur-sm lg:min-h-9 lg:px-3.5 lg:text-xs transition hover:border-white/40 hover:bg-black/70 hover:text-white"
        aria-label={`${game.title}のルール`}
      >
        ルール
      </Link>

      <div className="pointer-events-none relative z-10 flex flex-1 flex-col px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          <OriginChip origin={game.origin} />
          {primaryTag ? <span className={TAG_CHIP_CLASS}>{primaryTag}</span> : null}
        </div>
        <h3 className="font-display text-lg font-extrabold leading-snug tracking-tight text-white sm:text-xl">
          {game.title}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-fg-muted line-clamp-1 sm:line-clamp-2">
          {game.description}
        </p>
        <div className="mt-auto flex min-w-0 flex-nowrap items-center gap-2 pt-3">
          <GameMetaIndicators
            game={game}
            itemClassName="text-xs [&_svg]:h-3.5 [&_svg]:w-3.5"
            className="flex min-w-0 flex-1 flex-nowrap items-center gap-x-2 sm:gap-x-2.5"
          />
          {statsVisible ? (
            <div className="flex shrink-0 items-center">
              {showPlayCount ? (
                <PlayCountIndicator
                  count={playCount}
                  className="text-xs [&_svg]:h-3.5 [&_svg]:w-3.5"
                />
              ) : (
                <span
                  className="invisible inline-flex items-center gap-1 text-sm tabular-nums"
                  aria-hidden
                >
                  <span className="inline-block h-4 w-4" />
                  <span>0</span>
                </span>
              )}
            </div>
          ) : null}
        </div>
      </div>

      <Link
        href={playHref}
        className="absolute inset-0 z-[1] rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        aria-label={playable ? `${game.title}を遊ぶ` : `${game.title}の詳細`}
      />
    </article>
  );
}

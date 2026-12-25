"use client";

import Link from "@/components/AppLink";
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
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-raised transition-colors hover:border-accent/40 focus-within:border-accent/60">
      <GameCardArt game={game} />

      {showOnline || showCpu ? (
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col items-start gap-1.5 sm:gap-1">
          {showOnline ? <OnlineBadge className="backdrop-blur-sm" /> : null}
          {showCpu ? <CpuBadge className="backdrop-blur-sm" /> : null}
        </div>
      ) : null}

      <div className="flex flex-1 flex-col px-4 pt-2 sm:px-5">
        <h3 className="font-display text-lg font-extrabold leading-snug tracking-tight text-fg sm:text-xl">
          <Link
            href={playHref}
            className="after:absolute after:inset-0 after:z-10 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent"
            aria-label={playable ? `${game.title}を遊ぶ` : `${game.title}の詳細`}
          >
            {game.title}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-fg-muted">
          {game.description}
        </p>
        <div className="mb-3 mt-3 flex flex-wrap gap-1.5">
          <OriginChip origin={game.origin} />
          {primaryTag ? <span className={TAG_CHIP_CLASS}>{primaryTag}</span> : null}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pb-3">
          <GameMetaIndicators
            game={game}
            itemClassName="text-xs [&_svg]:h-3.5 [&_svg]:w-3.5"
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1"
          />
          {showPlayCount ? (
            <PlayCountIndicator
              count={playCount}
              className="text-xs [&_svg]:h-3.5 [&_svg]:w-3.5"
            />
          ) : null}
        </div>
      </div>
      {playable ? (
        <div className="flex justify-end border-t border-surface-border px-3 sm:px-4">
          <Link
            href={`/games/${game.slug}`}
            className="relative z-20 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-fg-muted hover:text-fg"
            aria-label={`${game.title}のルール`}
          >
            ルール
          </Link>
        </div>
      ) : null}
    </article>
  );
}

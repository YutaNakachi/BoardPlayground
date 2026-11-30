"use client";

import { useMemo } from "react";
import { CatalogSortSelect } from "@/components/CatalogSortSelect";
import { FilterChip } from "@/components/FilterChip";
import { GameCard } from "@/components/GameCard";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useCatalogSidebar } from "@/components/CatalogSidebarContext";
import { sortCatalogGames } from "@/lib/catalog-sort";
import {
  countCatalogFilters,
  countSidebarFilters,
  getCatalogTags,
  matchesCatalogFilters,
  type GameMeta,
  type GameTag,
} from "@/lib/games";
import { CATALOG_GRID_CLASS } from "@/lib/site-layout";
import { CATALOG_HEADING } from "@/lib/site";

function FilterIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M3 5h14M6 10h8M8.5 15h3"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

type Props = {
  games: GameMeta[];
  initialPlayCounts?: Record<string, number>;
};

export function GameCatalog({ games, initialPlayCounts = {} }: Props) {
  const {
    open: sidebarOpen,
    openSidebar,
    filters,
    setFilters,
    clearFilters,
    sort,
    setSort,
    sortOrder,
    toggleSortOrder,
  } = useCatalogSidebar();
  const { counts: clientCounts } = usePlayStats();
  const tags = getCatalogTags(games);
  const activeCount = countCatalogFilters(filters);
  const sidebarCount = countSidebarFilters(filters);

  const playCounts = useMemo(() => {
    const merged = { ...initialPlayCounts };
    for (const [slug, count] of Object.entries(clientCounts)) {
      if (count != null) merged[slug] = count;
    }
    return merged;
  }, [initialPlayCounts, clientCounts]);

  const displayed = useMemo(() => {
    const filtered = games.filter((game) => matchesCatalogFilters(game, filters));
    return sortCatalogGames(filtered, sort, sortOrder, playCounts);
  }, [games, filters, sort, sortOrder, playCounts]);

  function toggleTag(tag: GameTag) {
    setFilters({
      ...filters,
      tags: filters.tags.includes(tag)
        ? filters.tags.filter((item) => item !== tag)
        : [...filters.tags, tag],
    });
  }

  return (
    <section aria-labelledby="catalog-heading">
      <div className="mb-3 flex items-center gap-3">
        <h2
          id="catalog-heading"
          className="font-display text-xl font-extrabold tracking-tight sm:text-2xl"
        >
          {CATALOG_HEADING}
        </h2>
        <span
          className="inline-flex min-w-9 items-center justify-center rounded-md bg-surface-overlay px-2.5 py-1 ring-1 ring-surface-border"
          aria-label={`${displayed.length}件のゲーム`}
        >
          <span className="text-base font-bold tabular-nums text-accent">
            {displayed.length}
          </span>
        </span>
      </div>

      {/* 375px でも1行: 絞り込み（件数）+ 並び替え */}
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={openSidebar}
          aria-controls="site-sidebar"
          aria-expanded={sidebarOpen}
          aria-label={
            sidebarCount > 0
              ? `絞り込み（${sidebarCount}件の条件を適用中）`
              : undefined
          }
          className="btn-secondary min-h-11 shrink-0 px-3.5 text-sm"
        >
          <FilterIcon />
          絞り込み
          {sidebarCount > 0 ? (
            <span
              className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent-strong px-1.5 text-xs font-semibold tabular-nums text-white"
              aria-hidden
            >
              {sidebarCount}
            </span>
          ) : null}
        </button>
        {activeCount > 0 ? (
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-11 rounded-lg px-2 text-sm text-fg-muted transition hover:text-white max-sm:hidden"
          >
            条件をクリア（{activeCount}）
          </button>
        ) : null}
        <div className="ml-auto min-w-0">
          <CatalogSortSelect
            value={sort}
            order={sortOrder}
            onChange={setSort}
            onToggleOrder={toggleSortOrder}
          />
        </div>
      </div>

      {tags.length > 0 ? (
        <div
          className="mb-6 -mx-4 overflow-x-auto px-4 py-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="タグで絞る"
        >
          <div className="flex w-max gap-2">
            {tags.map((tag) => (
              <FilterChip
                key={tag}
                label={tag}
                active={filters.tags.includes(tag)}
                onClick={() => toggleTag(tag)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {displayed.length === 0 ? (
        <p className="text-fg-muted">
          該当するゲームはありません。キーワードやタグ、メニューの条件を変えてください。
        </p>
      ) : (
        <div className={CATALOG_GRID_CLASS}>
          {displayed.map((game) => (
            <GameCard
              key={game.slug}
              game={game}
              initialPlayCount={playCounts[game.slug]}
            />
          ))}
        </div>
      )}
    </section>
  );
}

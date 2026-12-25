"use client";

import Link from "@/components/AppLink";
import { HomeSection } from "@/components/home/HomeSection";
import { useJstToday } from "@/hooks/useJstToday";
import {
  NEWS_PATH,
  formatAnnouncementDisplayDate,
  formatAnnouncementLine,
  getPublishedAnnouncements,
  jstDateToDate,
  newsItemPath,
} from "@/lib/site-announcements";

const HOME_NEWS_COUNT = 3;

/** トップの「新着・お知らせ」。最新3件を /news の各項目へリンクする */
export function HomeNews({ builtOn }: { builtOn: string }) {
  const items = getPublishedAnnouncements(jstDateToDate(useJstToday(builtOn))).slice(0, HOME_NEWS_COUNT);
  if (items.length === 0) return null;

  return (
    <HomeSection
      id="home-news-heading"
      title="新着・お知らせ"
      more={{ href: NEWS_PATH, label: "お知らせ一覧" }}
    >
      <ul className="divide-y divide-surface-border overflow-hidden rounded-2xl border border-surface-border bg-surface-raised/70">
        {items.map((item) => {
          const date = formatAnnouncementDisplayDate(item);
          return (
            <li key={item.id}>
              <Link
                href={newsItemPath(item)}
                className="flex min-h-11 flex-col gap-0.5 px-4 py-3 transition hover:bg-surface-overlay sm:flex-row sm:items-baseline sm:gap-4 sm:px-5"
              >
                {date ? (
                  <time
                    dateTime={item.startsAt}
                    className="shrink-0 text-xs tabular-nums text-fg-subtle"
                  >
                    {date}
                  </time>
                ) : null}
                <span className="text-sm leading-relaxed text-fg">
                  {formatAnnouncementLine(item)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </HomeSection>
  );
}

"use client";

import Link from "@/components/AppLink";
import { useJstToday } from "@/hooks/useJstToday";
import {
  announcementLinkLabel,
  formatAnnouncementDisplayDate,
  formatAnnouncementLine,
  getPublishedAnnouncements,
  isExternalHref,
  jstDateToDate,
} from "@/lib/site-announcements";

const LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent transition hover:underline";

/** お知らせの一覧。掲載開始日の判定は見ている人の今日（日本時間）で行う */
export function NewsList({ builtOn }: { builtOn: string }) {
  const items = getPublishedAnnouncements(jstDateToDate(useJstToday(builtOn)));

  return items.length === 0 ? (
    <p className="text-fg-muted">現在お知らせはありません。</p>
  ) : (
    <ol className="max-w-3xl divide-y divide-surface-border overflow-hidden rounded-2xl border border-surface-border bg-surface-raised/70">
      {items.map((item) => {
        const date = formatAnnouncementDisplayDate(item);
        const label = announcementLinkLabel(item);
        const external = item.href ? isExternalHref(item.href) : false;
        return (
          <li
            key={item.id}
            id={item.id}
            className="scroll-mt-20 px-4 py-4 target:bg-accent/10 sm:px-6 sm:py-5"
          >
            <article>
              {date ? (
                <time
                  dateTime={item.startsAt}
                  className="text-xs tabular-nums text-fg-subtle"
                >
                  {date}
                </time>
              ) : null}
              <h2 className="mt-1 text-base font-semibold leading-relaxed text-fg">
                {formatAnnouncementLine(item)}
              </h2>
              {item.href && label ? (
                external ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={LINK_CLASS}
                  >
                    {label}
                  </a>
                ) : (
                  <Link href={item.href} className={LINK_CLASS}>
                    {label}
                    <span aria-hidden>→</span>
                  </Link>
                )
              ) : null}
            </article>
          </li>
        );
      })}
    </ol>
  );
}

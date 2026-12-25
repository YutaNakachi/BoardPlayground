"use client";

import { useMemo } from "react";
import Link from "@/components/AppLink";
import { AnnouncementDismissible } from "@/components/AnnouncementDismissible";
import { AnnouncementRotator } from "@/components/AnnouncementRotator";
import { useJstToday } from "@/hooks/useJstToday";
import { SITE_CONTAINER_CLASS } from "@/lib/site-layout";
import { NEWS_PATH, getActiveAnnouncements, jstDateToDate } from "@/lib/site-announcements";

export function SiteAnnouncementBar({ builtOn }: { builtOn: string }) {
  const today = useJstToday(builtOn);
  const { items, ids } = useMemo(() => {
    const items = getActiveAnnouncements(jstDateToDate(today));
    return { items, ids: items.map((item) => item.id) };
  }, [today]);
  if (items.length === 0) return null;

  return (
    <AnnouncementDismissible
      ids={ids}
      className="border-b border-surface-border bg-accent/10"
      innerClassName={`${SITE_CONTAINER_CLASS} flex items-center py-1.5 text-sm`}
    >
      <AnnouncementRotator key={ids.join("\u0000")} items={items} />
      {/* 閉じたお知らせも読み返せるよう一覧へのリンクを常に出す */}
      <Link
        href={NEWS_PATH}
        aria-label="お知らせ一覧"
        className="-my-2 ml-2 inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-1 text-xs text-fg-muted underline-offset-2 transition hover:text-white hover:underline"
      >
        <span className="max-sm:hidden">お知らせ</span>一覧
      </Link>
    </AnnouncementDismissible>
  );
}

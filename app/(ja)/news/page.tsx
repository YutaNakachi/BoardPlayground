import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/PageContainer";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  NEWS_PATH,
  announcementLinkLabel,
  formatAnnouncementDisplayDate,
  formatAnnouncementLine,
  getPublishedAnnouncements,
  isExternalHref,
  newsItemPath,
} from "@/lib/site-announcements";
import { buildPageMetadata, itemListJsonLd } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "お知らせ",
  description: `${SITE_NAME}のお知らせ一覧。新作ゲームの公開や機能の追加など、サイトの更新情報をまとめています。`,
  path: NEWS_PATH,
});

/**
 * 掲載開始日（startsAt）を過ぎたお知らせが再デプロイなしで載るよう、開かれるたびに作る。
 * Cloudflare では作り置きのページを作り直せない（open-next.config.ts）ため、定期再生成（revalidate）は使わない。
 */
export const dynamic = "force-dynamic";

const LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent transition hover:underline";

export default function NewsPage() {
  const items = getPublishedAnnouncements();

  return (
    <PageContainer>
      <Breadcrumbs
        items={[
          { name: "トップ", path: "/" },
          { name: "お知らせ", path: NEWS_PATH },
        ]}
      />

      <header className="mb-8 max-w-3xl">
        <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          お知らせ
        </h1>
        <p className="mt-4 leading-relaxed text-fg-muted">
          新作ゲームの公開や機能の追加など、{SITE_NAME}の更新情報です。
        </p>
      </header>

      {items.length === 0 ? (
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
      )}

      <JsonLd
        data={itemListJsonLd(
          "お知らせ",
          items.map((item) => ({
            name: formatAnnouncementLine(item),
            path: newsItemPath(item),
          }))
        )}
      />
    </PageContainer>
  );
}

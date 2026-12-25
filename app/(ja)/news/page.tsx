import type { Metadata } from "next";
import { NewsList } from "@/components/news/NewsList";
import { PageContainer } from "@/components/PageContainer";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  NEWS_PATH,
  formatAnnouncementLine,
  getPublishedAnnouncements,
  newsItemPath,
} from "@/lib/site-announcements";
import { buildPageMetadata, itemListJsonLd } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";
import { jstToday } from "@/lib/stats/jst-date";

export const metadata: Metadata = buildPageMetadata({
  title: "お知らせ",
  description: `${SITE_NAME}のお知らせ一覧。新作ゲームの公開や機能の追加など、サイトの更新情報をまとめています。`,
  path: NEWS_PATH,
});

/** ビルド時に作る。掲載開始日を過ぎたお知らせは、再デプロイしなくても一覧（NewsList）がブラウザ側で足す */
export const dynamic = "force-static";

export default function NewsPage() {
  const builtOn = jstToday();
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

      <NewsList builtOn={builtOn} />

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

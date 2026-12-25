import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { PageContainer } from "@/components/PageContainer";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { ARTICLES_PATH, ARTICLE_KIND_LABEL, articlePath, getAllArticles } from "@/lib/articles";
import { buildPageMetadata } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "読みもの｜ボードゲームの特集・勝ち方",
  description: `${SITE_NAME}の読みもの。場面別のおすすめゲーム特集や、三目並べ・ニムなどの勝ち方を解説しています。`,
  path: ARTICLES_PATH,
});

export default function ArticlesPage() {
  const articles = getAllArticles();
  return (
    <PageContainer>
      <Breadcrumbs
        items={[
          { name: "トップ", path: "/" },
          { name: "読みもの", path: ARTICLES_PATH },
        ]}
      />
      <h1 className="font-display text-3xl font-bold sm:text-4xl">読みもの</h1>
      <p className="mt-3 max-w-3xl leading-relaxed text-fg-muted">
        おすすめゲームの特集や、勝ち方の解説です。読んだら、そのまま無料で遊べます。
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {articles.map((a) => (
          <li key={a.slug}>
            <Link
              href={articlePath(a.slug)}
              className="flex h-full flex-col rounded-2xl border border-surface-border bg-surface-raised p-5 transition-colors hover:border-accent/40"
            >
              <span className="text-xs font-bold text-accent">{ARTICLE_KIND_LABEL[a.kind]}</span>
              <h2 className="mt-1 text-balance font-display text-lg font-bold leading-snug">{a.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-fg-muted">{a.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </PageContainer>
  );
}

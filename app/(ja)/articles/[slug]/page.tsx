import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import { ArticleBody, PlayPrompt, QuickPlay, rich } from "@/components/articles/ArticleBody";
import { PageContainer } from "@/components/PageContainer";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  ARTICLES_PATH,
  ARTICLE_KIND_LABEL,
  articlePath,
  getAllArticles,
  getArticleBySlug,
} from "@/lib/articles";
import { getGameBySlug } from "@/lib/games";
import { absoluteUrl, buildPageMetadata } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllArticles().map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) return { title: "記事が見つかりません" };
  return buildPageMetadata({
    title: article.seoTitle,
    description: article.description,
    path: articlePath(article.slug),
    ...(article.ogImage ? { ogImagePath: `${articlePath(article.slug)}/opengraph-image` } : {}),
  });
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) notFound();
  const game = article.gameSlug ? getGameBySlug(article.gameSlug) : undefined;
  const others = getAllArticles().filter((a) => a.slug !== article.slug);

  return (
    <PageContainer>
      <Breadcrumbs
        items={[
          { name: "トップ", path: "/" },
          { name: "読みもの", path: ARTICLES_PATH },
          { name: article.title, path: articlePath(article.slug) },
        ]}
      />
      <article className="mx-auto max-w-3xl">
        <header className="mb-10">
          <p className="text-sm font-bold text-accent">{ARTICLE_KIND_LABEL[article.kind]}</p>
          <h1 className="mt-2 text-balance font-display text-2xl font-bold leading-snug sm:text-4xl">{article.title}</h1>
          <p className="mt-3 text-sm text-fg-subtle">
            <time dateTime={article.updatedAt ?? article.publishedAt}>{formatDate(article.updatedAt ?? article.publishedAt)}</time>
            {article.updatedAt ? " 更新" : " 公開"}
          </p>
          <div className="mt-6 space-y-4 leading-8 text-fg">
            {article.lead.map((p) => (
              <p key={p}>{rich(p)}</p>
            ))}
          </div>
          {article.quickPlay ? (
            <div className="mt-6">
              <QuickPlay picks={article.quickPlay} />
            </div>
          ) : null}
          {game ? (
            <div className="mt-6">
              <PlayPrompt
                slug={game.slug}
                text={`読みながら試せます。**${game.title}**は登録なし・無料で、すぐに遊べます。`}
                label="無料で遊ぶ"
              />
            </div>
          ) : null}
        </header>
        <ArticleBody sections={article.sections} />
      </article>

      {others.length > 0 ? (
        <nav aria-labelledby="other-articles" className="mx-auto mt-16 max-w-3xl">
          <h2 id="other-articles" className="mb-4 text-xl font-bold">
            ほかの読みもの
          </h2>
          <ul className="space-y-2">
            {others.map((a) => (
              <li key={a.slug}>
                <Link href={articlePath(a.slug)} className="group flex min-h-11 items-start gap-2 py-1 text-accent">
                  <span className="mt-0.5 w-14 shrink-0 whitespace-nowrap rounded-full bg-surface-overlay py-0.5 text-center text-xs text-fg-muted">{ARTICLE_KIND_LABEL[a.kind]}</span>
                  <span className="group-hover:underline">{a.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: article.title,
          description: article.description,
          datePublished: article.publishedAt,
          dateModified: article.updatedAt ?? article.publishedAt,
          mainEntityOfPage: absoluteUrl(articlePath(article.slug)),
          author: { "@type": "Organization", name: SITE_NAME },
          publisher: { "@type": "Organization", name: SITE_NAME },
        }}
      />
    </PageContainer>
  );
}

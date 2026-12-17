import type { MetadataRoute } from "next";
import { MIND_GAME_PATHS, homePaths, gamePaths, hasEnglishGame } from "@/lib/i18n";
import { CATEGORY_INDEX_PATH, categoryPath, getCategoryGames, getVisibleCategories } from "@/lib/categories";
import { getAllGames, type GameMeta } from "@/lib/games";
import { ARTICLES_PATH, articlePath, getAllArticles } from "@/lib/articles";
import { NEWS_PATH, getPublishedAnnouncements } from "@/lib/site-announcements";
import {
  SHOW_ABOUT_PAGE,
  SITE_CONTACT_PATH,
  SITE_GUIDE_PATH,
  SITE_HELP_PATH,
  SITE_PRIVACY_PATH,
  SITE_RANKING_PATH,
  SITE_TERMS_PATH,
  SITE_URL,
} from "@/lib/site";

/** ビルド日時（静的ページの lastModified 用） */
const BUILD_DATE = new Date();

function gameLastModified(game: GameMeta): Date {
  return game.listedAt ? new Date(`${game.listedAt}T00:00:00+09:00`) : BUILD_DATE;
}

function latest(dates: readonly Date[]): Date {
  return dates.reduce((a, b) => (b > a ? b : a), dates[0] ?? BUILD_DATE);
}

/** お知らせ一覧は最新のお知らせの掲載開始日 */
function newsLastModified(): Date {
  const newest = getPublishedAnnouncements().find((item) => item.startsAt);
  return newest?.startsAt ? new Date(`${newest.startsAt}T00:00:00+09:00`) : BUILD_DATE;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL;
  const listed = getAllGames();

  // 掲載ゲームのみ（未掲載は noindex のため載せない）。プレイ画面はルールページより優先度を下げる
  const games: MetadataRoute.Sitemap = listed.flatMap((game) => [
    {
      url: `${base}/games/${game.slug}`,
      lastModified: gameLastModified(game),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    },
    {
      url: `${base}/play/${game.slug}`,
      lastModified: gameLastModified(game),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    },
  ]);

  const categories: MetadataRoute.Sitemap = [
    {
      url: `${base}${CATEGORY_INDEX_PATH}`,
      lastModified: latest(listed.map(gameLastModified)),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    ...getVisibleCategories(listed).map((category) => ({
      url: `${base}${categoryPath(category.key)}`,
      lastModified: latest(getCategoryGames(category, listed).map(gameLastModified)),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];

  const staticPages: MetadataRoute.Sitemap = [
    { url: base, lastModified: BUILD_DATE, changeFrequency: "weekly", priority: 1 },
    { url: base + homePaths.en, lastModified: BUILD_DATE, changeFrequency: "weekly", priority: 1 },
    { url: `${base}${SITE_RANKING_PATH}`, lastModified: BUILD_DATE, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}${NEWS_PATH}`, lastModified: newsLastModified(), changeFrequency: "weekly", priority: 0.6 },
    { url: `${base}${SITE_GUIDE_PATH}`, lastModified: BUILD_DATE, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}${SITE_HELP_PATH}`, lastModified: BUILD_DATE, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}${SITE_TERMS_PATH}`, lastModified: BUILD_DATE, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}${SITE_PRIVACY_PATH}`, lastModified: BUILD_DATE, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}${SITE_CONTACT_PATH}`, lastModified: BUILD_DATE, changeFrequency: "monthly", priority: 0.4 },
  ];
  if (SHOW_ABOUT_PAGE) {
    staticPages.push({ url: `${base}/about`, lastModified: BUILD_DATE, changeFrequency: "monthly", priority: 0.5 });
  }

  const translated: MetadataRoute.Sitemap = listed.filter(game => hasEnglishGame(game.slug)).flatMap(game =>
    (["games", "play"] as const).map(section => ({
      url: base + gamePaths(section, game.slug).en,
      changeFrequency: "monthly" as const,
    }))
  );
  translated.push({ url: base + MIND_GAME_PATHS.en, changeFrequency: "weekly" as const });
  const articleList = getAllArticles();
  const articles: MetadataRoute.Sitemap = [
    {
      url: `${base}${ARTICLES_PATH}`,
      lastModified: articleList[0] ? new Date(`${articleList[0].publishedAt}T00:00:00+09:00`) : BUILD_DATE,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    ...articleList.map((article) => ({
      url: `${base}${articlePath(article.slug)}`,
      lastModified: new Date(`${article.updatedAt ?? article.publishedAt}T00:00:00+09:00`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
  return [...staticPages, ...articles, ...categories, ...games, ...translated];
}

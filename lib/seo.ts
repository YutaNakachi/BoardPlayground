import { localizedAlternates, translatedPaths, type Locale } from "@/lib/i18n";
import type { Metadata } from "next";
import type { GameMeta } from "@/lib/games";
import { SITE_DESCRIPTION, SITE_NAME, SITE_NAME_EN, SITE_URL } from "@/lib/site";

type JsonLdObject = Record<string, unknown>;

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/** サイト内パス（`/games/x`）を絶対 URL にする */
export function absoluteUrl(path: string): string {
  if (path === "/" || path === "") return `${SITE_URL}/`;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** 未掲載ページ（直リンク専用）用 */
export const NOINDEX_ROBOTS: Metadata["robots"] = { index: false, follow: false };

type PageSeoInput = {
  /** `<title>`（テンプレート `%s — ボドパッ！` が付く） */
  title: string;
  description: string;
  /** canonical にするサイト内パス */
  path: string;
  /**
   * OG 画像のサイト内パス。省略時はサイト共通の `/opengraph-image`。
   * 同じセグメントに opengraph-image ファイルがあるページは null（ファイルベースに任せる）
   */
  ogImagePath?: string | null;
  noindex?: boolean;
};

/**
 * ページ単位の metadata（canonical・OG・Twitter）をまとめて作る。
 * openGraph はレイアウトの値を丸ごと上書きするので siteName / locale も毎回入れる。
 */
export function buildPageMetadata({
  title,
  description,
  path,
  ogImagePath = "/opengraph-image",
  noindex,
}: PageSeoInput): Metadata {
  const images = ogImagePath ? [{ url: ogImagePath, width: 1200, height: 630 }] : undefined;
  const translations = !noindex && translatedPaths(path);
  const ogTitle = `${title} — ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: translations ? localizedAlternates("ja", translations) : { canonical: path },
    openGraph: {
      type: "website",
      locale: "ja_JP",
      siteName: SITE_NAME,
      title: ogTitle,
      description,
      url: path,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      ...(images ? { images: images.map((image) => image.url) } : {}),
    },
    ...(noindex ? { robots: NOINDEX_ROBOTS } : {}),
  };
}

export function websiteJsonLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: absoluteUrl("/"),
    name: SITE_NAME,
    alternateName: SITE_NAME_EN,
    description: SITE_DESCRIPTION,
    inLanguage: ["ja", "en"],
    publisher: { "@id": ORGANIZATION_ID },
  };
}

export function organizationJsonLd(): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: SITE_NAME_EN,
    url: absoluteUrl("/"),
    logo: absoluteUrl("/icon.png"),
  };
}

export type BreadcrumbItem = { name: string; path: string };

export function breadcrumbJsonLd(items: readonly BreadcrumbItem[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function gameJsonLd(
  game: GameMeta,
  options: { aliases?: readonly string[]; description?: string; locale?: Locale } = {}
): JsonLdObject {
  const english = options.locale === "en";
  const path = `${english ? "/en" : ""}/games/${game.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "Game",
    "@id": `${absoluteUrl(path)}#game`,
    name: game.title,
    ...(options.aliases && options.aliases.length > 0
      ? { alternateName: [...options.aliases] }
      : {}),
    description: options.description ?? game.description,
    url: absoluteUrl(path),
    image: absoluteUrl(english ? `/games/${game.slug}/catalog-cover.webp` : `${path}/opengraph-image`),
    inLanguage: options.locale ?? "ja",
    isAccessibleForFree: true,
    genre: english ? undefined : [...game.tags],
    timeRequired: `PT${game.durationMinutes}M`,
    numberOfPlayers: {
      "@type": "QuantitativeValue",
      minValue: game.playersMin,
      maxValue: game.playersMax,
    },
    publisher: { "@id": ORGANIZATION_ID },
  };
}

export type ItemListEntry = { name: string; path: string };

export function itemListJsonLd(name: string, items: readonly ItemListEntry[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  };
}

export type FaqEntry = { question: string; answer: string };

export function faqPageJsonLd(items: readonly FaqEntry[]): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

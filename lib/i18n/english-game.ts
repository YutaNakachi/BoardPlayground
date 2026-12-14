import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAllRegisteredGames, getRegisteredGameBySlug } from "@/lib/games";
import { NOINDEX_ROBOTS } from "@/lib/seo";
import { loadGameRules } from "@/lib/game-rules";
import { gameCopy } from "@/lib/i18n/en";
import { gamePaths, hasEnglishGame, localizedAlternates, locales } from "@/lib/i18n";

export function englishGameParams() {
  return getAllRegisteredGames().filter(g => hasEnglishGame(g.slug)).map(({ slug }) => ({ slug }));
}

export function englishGame(slug: string) {
  const game = getRegisteredGameBySlug(slug);
  const copy = gameCopy[slug];
  if (!game || !copy || !hasEnglishGame(slug)) notFound();
  const rules = loadGameRules(slug, undefined, "en");
  if (!rules) notFound();
  return { game: { ...game, title: copy[0], description: copy[1] }, rules };
}

export function englishGameMetadata(slug: string, section: "games" | "play"): Metadata {
  const { game } = englishGame(slug);
  const paths = gamePaths(section, slug);
  const title = section === "play" ? `Play ${game.title} Free in Your Browser` : `How to Play ${game.title} | Rules and Tips`;
  const description = game.description;
  const images = [game.listed ? `/games/${slug}/catalog-cover.webp` : "/en/opengraph-image"];
  return {
    title, description,
    alternates: game.listed ? localizedAlternates("en", paths) : { canonical: paths.en },
    ...(!game.listed && { robots: NOINDEX_ROBOTS }),
    openGraph: { title, description, url: paths.en, locale: locales.en.og, siteName: locales.en.name, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

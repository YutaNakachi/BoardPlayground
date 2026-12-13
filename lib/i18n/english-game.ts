import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAllGames, getGameBySlug } from "@/lib/games";
import { loadGameRules } from "@/lib/game-rules";
import { gameCopy } from "@/lib/i18n/en";
import { gamePaths, hasEnglishGame, localizedAlternates, locales } from "@/lib/i18n";

export function englishGameParams() {
  return getAllGames().filter(g => hasEnglishGame(g.slug)).map(({ slug }) => ({ slug }));
}

export function englishGame(slug: string) {
  const game = getGameBySlug(slug);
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
  const images = [`/games/${slug}/catalog-cover.webp`];
  return {
    title, description,
    alternates: localizedAlternates("en", paths),
    openGraph: { title, description, url: paths.en, locale: locales.en.og, siteName: locales.en.name, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

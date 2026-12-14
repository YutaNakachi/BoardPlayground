import { SITE_NAME, SITE_NAME_EN } from "@/lib/site";

export const locales = {
  ja: { label: "日本語", home: "/", name: SITE_NAME, og: "ja_JP" },
  en: { label: "English", home: "/en", name: SITE_NAME_EN, og: "en_US" },
} as const;

export type Locale = keyof typeof locales;

export const englishGames = [
  "hex", "mancala", "brandubh", "hasami-shogi", "king-and-spy", "monk-memory",
  "klondike", "spider", "mahjong-solitaire", "reversi", "checkers", "number-read",
  "jirai-glico", "limited-element", "overheat-chicken",
  "tic-tac-toe", "gomoku", "gravity-four", "dots-and-boxes", "nim", "nine-mens-morris",
] as const;

export function hasEnglishGame(slug: string) {
  return englishGames.some(key => key === slug);
}

export function gamePaths(section: "games" | "play", slug: string) {
  const ja = `/${section}/${slug}`;
  return { ja, en: `/en${ja}` };
}

/** ゲーム以外で英語版があるページ（日本語のパス） */
export const MIND_GAME_PATHS = { ja: "/category/mind-game", en: "/en/category/mind-game" } as const;

export function translatedPaths(path: string) {
  if (path === MIND_GAME_PATHS.ja) return { ...MIND_GAME_PATHS };
  const match = /^\/(games|play)\/([^/]+)$/.exec(path);
  return match && hasEnglishGame(match[2]) ? { ja: path, en: `/en${path}` } : undefined;
}

export const homePaths = { ja: locales.ja.home, en: locales.en.home };

export function localizedAlternates(locale: Locale, paths: Record<Locale, string>) {
  return {
    canonical: paths[locale],
    languages: { ...paths, "x-default": paths.ja },
  };
}

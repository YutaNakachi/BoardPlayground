import { SITE_NAME, SITE_NAME_EN } from "@/lib/site";

export const locales = {
  ja: { label: "日本語", home: "/", name: SITE_NAME, og: "ja_JP" },
  en: { label: "English", home: "/en", name: SITE_NAME_EN, og: "en_US" },
} as const;

export type Locale = keyof typeof locales;

// Only add routes here once their translations exist.
export const homePaths = { ja: locales.ja.home, en: locales.en.home };

export function localizedAlternates(locale: Locale, paths: Record<Locale, string>) {
  return {
    canonical: paths[locale],
    languages: { ...paths, "x-default": paths.ja },
  };
}

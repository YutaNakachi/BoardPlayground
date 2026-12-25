import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { MindGameFeature } from "@/components/MindGameFeature";
import { PageContainer } from "@/components/PageContainer";
import { getCategoryByKey, getCategoryGames } from "@/lib/categories";
import { MIND_GAME_PATHS, locales, localizedAlternates } from "@/lib/i18n";
import { mindGamePicks } from "@/lib/mind-games";

const title = "Mind Games for Two";
const description =
  "Free two-player mind games in your browser. Read your rival, bluff and guess: hidden traps on a stairway, a king hiding among citizens, one chip too many. Play on one device, against the CPU or online. No sign-up.";

export const metadata: Metadata = {
  title: { absolute: `${title} — Free Browser Games | ${locales.en.name}` },
  description,
  alternates: localizedAlternates("en", MIND_GAME_PATHS),
  openGraph: {
    type: "website",
    locale: locales.en.og,
    siteName: locales.en.name,
    title,
    description,
    url: MIND_GAME_PATHS.en,
    images: ["/en/opengraph-image"],
  },
  twitter: { card: "summary_large_image", images: ["/en/opengraph-image"] },
};

export default function EnglishMindGames() {
  const category = getCategoryByKey(MIND_GAME_PATHS.ja.split("/").pop() ?? "");
  const picks = category ? mindGamePicks(getCategoryGames(category)) : [];
  return (
    <PageContainer>
      <Link href="/en" className="inline-flex min-h-11 items-center text-fg-muted">← All games</Link>
      <header className="mb-8 max-w-3xl">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
        <div className="mt-4 space-y-3 leading-relaxed text-fg">
          <p>These games are won by reading your rival, not by luck. Guess where the traps are, hide your king, or push your luck one chip at a time.</p>
          <p>Pick the kind of mind game you like. Every game is free, runs in your browser and needs no sign-up.</p>
        </div>
      </header>
      <MindGameFeature picks={picks} />
    </PageContainer>
  );
}

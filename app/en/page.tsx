import type { Metadata } from "next";
import { PageContainer } from "@/components/PageContainer";
import { GameCardArt } from "@/components/game-art/GameCardArt";
import { getAllGames } from "@/lib/games";
import { MIND_GAME_PATHS, hasEnglishGame, homePaths, locales, localizedAlternates } from "@/lib/i18n";
import { gameCopy, home } from "@/lib/i18n/en";
import { CATALOG_GRID_CLASS } from "@/lib/site-layout";

export const metadata: Metadata = {
  title: { absolute: `${home.title} — ${locales.en.name}` },
  description: home.description,
  alternates: localizedAlternates("en", homePaths),
  openGraph: {
    type: "website",
    locale: locales.en.og,
    siteName: locales.en.name,
    title: home.title,
    description: home.description,
    url: homePaths.en,
    images: ["/en/opengraph-image"],
  },
  twitter: { card: "summary_large_image", images: ["/en/opengraph-image"] },
};

export default function EnglishHome() {
  const entries = getAllGames().flatMap(game => {
    const copy = gameCopy[game.slug];
    if (!copy || game.status !== "playable") return [];
    const [name, summary] = copy;
    const players = game.players.replace("〜", "–").replace("・", " or ");
    const english = hasEnglishGame(game.slug);
    return [{ game, name, summary, players, english }];
  }).sort((a, b) => Number(b.english) - Number(a.english));

  return (
    <PageContainer>
      <h1 className="font-display text-3xl font-extrabold sm:text-5xl">{home.heading}</h1>
      <p className="mt-3 text-lg text-fg">{home.intro}</p>
      <p className="mt-2 text-sm text-fg-muted">{home.note}</p>
      <nav className="mt-5 flex flex-wrap gap-2">
        {home.groups.map((label, i) => (
          <a key={label} className="btn-secondary btn-sm min-h-11" href={`#group-${i}`}>{label}</a>
        ))}
        <a className="btn-secondary btn-sm min-h-11" href={MIND_GAME_PATHS.en}>Mind games for two</a>
      </nav>
      {home.groups.map((label, i) => (
        <section key={label} id={`group-${i}`} className="mt-10 scroll-mt-5">
          <h2 className="mb-4 font-display text-2xl font-bold">{label}</h2>
          <div className={CATALOG_GRID_CLASS}>
            {entries.filter(({ game }) => Math.min(game.playersMax, 3) === i + 1).map(({ game, name, summary, players, english }) => (
              <article key={game.slug} className="flex flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-raised">
                <GameCardArt game={game} />
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-display text-xl font-bold">{name}</h3>
                  <p className="mt-1 text-sm text-accent">{players} {players === "1" ? "player" : "players"} · {game.durationMinutes} min</p>
                  <p className="mb-4 mt-2 flex-1 text-sm leading-relaxed text-fg-muted">{summary}</p>
                  {game.origin === "tribute" && <p className="mb-2 text-xs text-fg-subtle">{home.unofficial}</p>}
                  <p className={`mb-2 text-xs ${english ? "font-semibold text-accent" : "text-fg-muted"}`}>{english ? "English" : "Japanese only"}</p>
                  <div className="flex gap-2">
                    <a href={`${english ? "/en" : ""}/play/${game.slug}`} hrefLang={english ? "en" : "ja"} aria-label={`Play ${name} in ${english ? "English" : "Japanese"}`} className="btn-primary btn-md flex-1">{home.play}</a>
                    <a href={`${english ? "/en" : ""}/games/${game.slug}`} hrefLang={english ? "en" : "ja"} aria-label={`${name} rules in ${english ? "English" : "Japanese"}`} className="btn-secondary btn-md">{home.rules}</a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </PageContainer>
  );
}

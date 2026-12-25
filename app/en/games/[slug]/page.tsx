import Link from "@/components/AppLink";
import { PageContainer } from "@/components/PageContainer";
import { GameRulesView } from "@/components/rules/GameRulesView";
import { RulesPlayLink } from "@/components/rules/RulesPlayLink";
import { JsonLd } from "@/components/seo/JsonLd";
import { gameJsonLd } from "@/lib/seo";
import { englishGame, englishGameMetadata, englishGameParams } from "@/lib/i18n/english-game";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return englishGameParams();
}

export async function generateMetadata({ params }: Props) {
  return englishGameMetadata((await params).slug, "games");
}

export default async function EnglishRules({ params }: Props) {
  const { slug } = await params;
  const { game, rules } = englishGame(slug);
  const play = (
    <RulesPlayLink slug={slug} locale="en" trackClick={game.listed} className="btn-primary btn-lg">
      Play {game.title}
    </RulesPlayLink>
  );
  return (
    <PageContainer padding="compact">
      <article className="mx-auto max-w-4xl space-y-5">
        <Link href="/en" className="inline-flex min-h-11 items-center text-fg-muted">← All games</Link>
        <h1 className="font-display text-3xl font-bold">How to play {game.title}</h1>
        <p className="text-accent">
          {game.playersMax === 1 ? "1 player" : `${game.players.replace("〜", "–").replace("・", " or ")} players`} · About {game.durationMinutes} min
        </p>
        <p>{game.description}</p>
        {play}
        <div className="rounded-2xl border border-surface-border bg-surface-raised p-4 sm:p-8">
          <GameRulesView rules={rules} />
        </div>
        {play}
      </article>
      {game.listed && <JsonLd data={gameJsonLd(game, { locale: "en" })} />}
    </PageContainer>
  );
}

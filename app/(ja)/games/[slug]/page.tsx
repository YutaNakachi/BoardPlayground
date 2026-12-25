import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { articlePath, getStrategyArticleForGame } from "@/lib/articles";
import { notFound } from "next/navigation";
import { GameCard } from "@/components/GameCard";
import { GameMetaIndicators } from "@/components/GameMetaIndicators";
import { GameRulesOnlineBadge } from "@/components/GameRulesOnlineBadge";
import { PageContainer } from "@/components/PageContainer";
import { OriginChip } from "@/components/OriginChip";
import { GameRulesView } from "@/components/rules/GameRulesView";
import { RulesPlayLink } from "@/components/rules/RulesPlayLink";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  CATEGORY_INDEX_PATH,
  MIND_GAME_PATH,
  categoryPath,
  getOriginCategory,
  getRelatedGames,
  getTagCategory,
  isSolitaireGame,
  SOLO_CATEGORY_PATH,
} from "@/lib/categories";
import { TAG_CHIP_CLASS } from "@/lib/chip-styles";
import { extractGameFaq } from "@/lib/game-faq";
import { loadGameRules } from "@/lib/game-rules";
import {
  buildGameRulesDescription,
  buildGameRulesTitle,
  getGameAliases,
  getGameKeywords,
  getGameRulesIntro,
} from "@/lib/game-seo";
import {
  getAllGames,
  getGameBySlug,
  getAllRegisteredGames,
  getRegisteredGameBySlug,
} from "@/lib/games";
import { buildPageMetadata, faqPageJsonLd, gameJsonLd } from "@/lib/seo";
import { CATALOG_GRID_CLASS } from "@/lib/site-layout";
import { isProductionSite } from "@/lib/site-env";

const CHIP_LINK_CLASS =
  "transition hover:brightness-125 hover:ring-white/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getAllRegisteredGames().map((game) => ({ slug: game.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const game = getRegisteredGameBySlug(slug);
  if (!game) return { title: "ゲームが見つかりません" };
  return {
    ...buildPageMetadata({
      title: buildGameRulesTitle(game),
      description: buildGameRulesDescription(game),
      path: `/games/${game.slug}`,
      ogImagePath: `/games/${game.slug}/opengraph-image`,
      noindex: !game.listed,
    }),
    keywords: getGameKeywords(game),
  };
}

/** 心理戦のルールページから、駆け引きが似ている次の1本へ案内する */
const NEXT_MIND_GAME: Readonly<Partial<Record<string, { slug: string; lead: string }>>> = {
  "jirai-glico": { slug: "monk-memory", lead: "隠れた地雷を読んだら、次は伏せ札の坊主を見抜ける？" },
  "king-and-spy": { slug: "coin-smuggling", lead: "切り札を出す瞬間を読めたら、次はカバンの中身を読み合う勝負へ。" },
  "coin-smuggling": { slug: "king-and-spy", lead: "隠す側と見抜く側の読み合いが気に入ったら、次は切り札を出す瞬間を読む勝負へ。" },
};

export default async function GameDetailPage({ params }: Props) {
  const { slug } = await params;
  const game = getRegisteredGameBySlug(slug);
  if (!game) notFound();

  const rules = loadGameRules(slug, game);
  if (!rules) notFound();

  const faq = extractGameFaq(rules.sections);
  const aliases = getGameAliases(game.slug);
  const originCategory = getOriginCategory(game.origin);
  const solitaire = game.listed && isSolitaireGame(game.slug);
  const related = solitaire
    ? getAllGames().filter((other) =>
        other.slug !== slug && isSolitaireGame(other.slug) && other.status === "playable"
      )
    : getRelatedGames(game, 4);
  const playable = game.status === "playable";
  const rulesIntro = getGameRulesIntro(game);
  const playLabel = rulesIntro || solitaire ? "無料で遊ぶ" : "遊ぶ！";
  const trackPlayClick = game.listed && isProductionSite();
  const path = `/games/${game.slug}`;
  const strategyArticle = game.listed ? getStrategyArticleForGame(slug) : undefined;
  const nextMindGameLink = NEXT_MIND_GAME[slug];
  const nextMindGameMeta = nextMindGameLink ? getGameBySlug(nextMindGameLink.slug) : undefined;
  const nextMindGame = nextMindGameLink && nextMindGameMeta ? { lead: nextMindGameLink.lead, game: nextMindGameMeta } : null;

  return (
    <PageContainer>
      <Breadcrumbs
        items={[
          { name: "トップ", path: "/" },
          originCategory
            ? { name: originCategory.label, path: categoryPath(originCategory.key) }
            : { name: "カテゴリ", path: CATEGORY_INDEX_PATH },
          { name: game.title, path },
        ]}
      />

      <header className="mb-10">
        <div className="mb-4 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {originCategory ? (
              <Link
                href={categoryPath(originCategory.key)}
                className={`rounded-full ${CHIP_LINK_CLASS}`}
              >
                <OriginChip origin={game.origin} className="inline-flex rounded-full px-3 py-1" />
              </Link>
            ) : (
              <OriginChip origin={game.origin} className="rounded-full px-3 py-1" />
            )}
            {game.tags.map((tag) => {
              const tagCategory = getTagCategory(tag);
              return tagCategory ? (
                <Link
                  key={tag}
                  href={categoryPath(tagCategory.key)}
                  className={`${TAG_CHIP_CLASS} rounded-full px-3 py-1 ${CHIP_LINK_CLASS}`}
                >
                  {tag}
                </Link>
              ) : (
                <span key={tag} className={`${TAG_CHIP_CLASS} rounded-full px-3 py-1`}>
                  {tag}
                </span>
              );
            })}
            <GameRulesOnlineBadge slug={slug} />
          </div>
          <GameMetaIndicators game={game} />
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="font-display text-3xl font-bold sm:text-4xl">
            {game.title}
            <span className="ml-1 text-base font-medium text-fg-muted sm:text-lg">
              のルールと遊び方
            </span>
          </h1>
          {playable ? (
            <RulesPlayLink
              slug={game.slug}
              trackClick={trackPlayClick}
              className="btn-play inline-flex min-h-11 w-full shrink-0 items-center justify-center px-8 py-3 text-base sm:w-auto"
            >
              {playLabel}
            </RulesPlayLink>
          ) : null}
        </div>
        {aliases.length > 0 ? (
          <p className="mt-3 text-sm text-fg-muted">別名: {aliases.join("、")}</p>
        ) : null}
        <p className="mt-4 text-lg leading-relaxed text-fg">
          {rulesIntro ?? game.description}
        </p>
      </header>

      <section className="mb-10 rounded-2xl border border-surface-border bg-surface-raised p-6 sm:p-8">
        <GameRulesView
          rules={rules}
          variant="page"
          midSlot={
            playable ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-accent/40 bg-surface-overlay px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm leading-7 text-fg">ここまでわかれば遊べます。続きは遊びながら読んでも大丈夫です。</p>
                <RulesPlayLink slug={game.slug} trackClick={trackPlayClick} className="btn-primary btn-sm min-h-11 shrink-0 px-5">
                  {playLabel}
                </RulesPlayLink>
              </div>
            ) : undefined
          }
        />
      </section>

      {playable ? (
        <RulesPlayLink
          slug={game.slug}
          trackClick={trackPlayClick}
          className="btn-play inline-flex min-h-11 w-full items-center justify-center px-8 py-3 text-base sm:w-auto"
        >
          {playLabel}
        </RulesPlayLink>
      ) : (
        <p className="text-fg-muted">プレイ実装は準備中です。</p>
      )}

      {strategyArticle ? (
        <aside className="mt-8 rounded-2xl border border-surface-border bg-surface-raised px-5 py-3">
          <Link href={articlePath(strategyArticle.slug)} className="inline-flex min-h-11 items-center font-bold text-accent hover:underline">
            勝ち方を詳しく：{strategyArticle.title.split("：")[0]}を読む →
          </Link>
        </aside>
      ) : null}

      {game.listed && game.tags.includes("心理戦") && (
        <aside className="mt-8 rounded-2xl border border-surface-border bg-surface-raised px-5 py-3">
          {nextMindGame ? (
            <p className="mt-2 text-fg-muted">
              {nextMindGame.lead}
              <Link href={`/games/${nextMindGame.game.slug}`} className="inline-flex min-h-11 items-center font-semibold text-accent hover:underline">
                {nextMindGame.game.title}のルールを見る
              </Link>
            </p>
          ) : null}
          <Link href={MIND_GAME_PATH} className="inline-flex min-h-11 items-center font-bold text-accent hover:underline">
            頭脳戦・心理戦ゲーム特集で次の勝負を探す →
          </Link>
        </aside>
      )}

      {related.length > 0 ? (
        <section className="mt-14" aria-labelledby="related-games">
          <h2 id="related-games" className="mb-4 text-xl font-bold">
            {solitaire ? "ほかのソリティア" : "似ているゲーム"}
          </h2>
          <div className={CATALOG_GRID_CLASS}>
            {related.map((other) => (
              <GameCard key={other.slug} game={other} />
            ))}
          </div>
          <p className="mt-6 text-sm">
            <Link
              href={solitaire ? SOLO_CATEGORY_PATH : CATEGORY_INDEX_PATH}
              className="inline-flex min-h-11 items-center text-accent hover:underline"
            >
              {solitaire ? "1人で遊べるゲームを見る" : "カテゴリからほかのゲームを探す"}
            </Link>
          </p>
        </section>
      ) : null}

      <JsonLd data={gameJsonLd(game, { aliases, description: buildGameRulesDescription(game) })} />
      {faq.length > 0 ? <JsonLd data={faqPageJsonLd(faq)} /> : null}
    </PageContainer>
  );
}

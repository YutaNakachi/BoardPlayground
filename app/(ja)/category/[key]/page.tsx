import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import { CategoryLinks } from "@/components/CategoryLinks";
import { GameCard } from "@/components/GameCard";
import { MindGameFeature } from "@/components/MindGameFeature";
import { mindGamePicks } from "@/lib/mind-games";
import { PageContainer } from "@/components/PageContainer";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  CATEGORY_INDEX_PATH,
  MIND_GAME_PATH,
  categoryPath,
  getCategoryByKey,
  getCategoryGames,
  getVisibleCategories,
  isSolitaireGame,
} from "@/lib/categories";
import { buildPageMetadata, itemListJsonLd } from "@/lib/seo";
import { CATALOG_GRID_CLASS } from "@/lib/site-layout";

type Props = { params: Promise<{ key: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getVisibleCategories().map((category) => ({ key: category.key }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const category = getCategoryByKey(key);
  if (!category) return { title: "カテゴリが見つかりません" };
  return buildPageMetadata({
    title: categoryPath(key) === MIND_GAME_PATH
      ? `${category.heading}｜2人で遊べる無料ブラウザゲーム`
      : `${category.heading}一覧｜無料でブラウザですぐ遊べる`,
    description: category.description,
    path: categoryPath(category.key),
  });
}

export default async function CategoryPage({ params }: Props) {
  const { key } = await params;
  const category = getCategoryByKey(key);
  if (!category) notFound();

  const games = getCategoryGames(category);
  if (games.length === 0) notFound();

  const isSolo = key === "solo";
  const isMindGame = categoryPath(key) === MIND_GAME_PATH;
  const solitaireGames = isSolo
    ? games.filter((game) => isSolitaireGame(game.slug) && game.status === "playable")
    : [];
  const groups = solitaireGames.length > 0
    ? [
        { heading: "ソリティア", games: solitaireGames },
        { heading: "ほかの1人用ゲーム", games: games.filter((game) => !solitaireGames.includes(game)) },
      ].filter((group) => group.games.length > 0)
    : [{ heading: null, games }];
  const otherCategories = getVisibleCategories();
  const cpuCategory = isSolo ? otherCategories.find((item) => item.key === "cpu") : undefined;

  return (
    <PageContainer>
      <Breadcrumbs
        items={[
          { name: "トップ", path: "/" },
          { name: "カテゴリ", path: CATEGORY_INDEX_PATH },
          { name: category.label, path: categoryPath(category.key) },
        ]}
      />

      <header className="mb-8 max-w-3xl">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{category.heading}</h1>
        <div className="mt-4 space-y-3 leading-relaxed text-fg">
          {category.intro.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        {cpuCategory ? (
          <nav aria-label="1人での遊び方" className="mt-4 grid grid-cols-2 gap-2 sm:flex">
            <a href="#solo-puzzles" className="btn-secondary btn-md px-3 sm:px-6">
              1人用パズル
            </a>
            <Link href={categoryPath(cpuCategory.key)} className="btn-secondary btn-md px-3 sm:px-6">
              CPU対戦
            </Link>
          </nav>
        ) : null}
        {!isMindGame && <p className="mt-3 text-sm text-fg-muted">
          {isSolo ? `1人用パズル ${games.length}件` : `${games.length}件のゲーム`}
        </p>}
      </header>

      {isMindGame && (
        <>
          <MindGameFeature picks={mindGamePicks(games)} />
          <h2 className="mb-4 font-display text-xl font-bold">頭脳戦・心理戦ゲーム一覧（{games.length}件）</h2>
        </>
      )}

      <div id={isSolo ? "solo-puzzles" : undefined} className="scroll-mt-20 space-y-10">
        {groups.map((group) => (
          <div key={group.heading ?? category.key}>
            {group.heading ? <h2 className="mb-4 text-xl font-bold">{group.heading}</h2> : null}
            <div className={CATALOG_GRID_CLASS}>
              {group.games.map((game) => (
                <GameCard key={game.slug} game={game} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <section className="mt-14" aria-labelledby="other-categories">
        <h2 id="other-categories" className="mb-4 text-xl font-bold">
          ほかのカテゴリから探す
        </h2>
        <CategoryLinks categories={otherCategories} currentKey={category.key} />
        <p className="mt-6 text-sm">
          <Link href="/" className="text-accent hover:underline">
            すべてのゲームを見る
          </Link>
          <span className="mx-2 text-fg-subtle">/</span>
          <Link href={CATEGORY_INDEX_PATH} className="text-accent hover:underline">
            カテゴリ一覧
          </Link>
        </p>
      </section>

      <JsonLd
        data={itemListJsonLd(
          category.heading,
          groups.flatMap((group) => group.games.map((game) => ({
            name: game.title,
            path: `/games/${game.slug}`,
          })))
        )}
      />
    </PageContainer>
  );
}

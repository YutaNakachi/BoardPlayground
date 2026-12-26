import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import { OnlineMatchFrame } from "@/components/play/shared/OnlineMatchFrame";
import { PlayPageShell } from "@/components/play/PlayPageShell";
import { CATEGORY_INDEX_PATH, getRelatedGames, isSolitaireGame, SOLO_CATEGORY_PATH } from "@/lib/categories";
import { loadGameRules } from "@/lib/game-rules";
import { buildGamePlayDescription, buildGamePlayTitle } from "@/lib/game-seo";
import { getRegisteredGameBySlug } from "@/lib/games";
import { playComponents } from "@/lib/play-registry";
import { buildPageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return Object.keys(playComponents).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const game = getRegisteredGameBySlug(slug);
  if (!game) return { title: "ゲームが見つかりません" };
  return buildPageMetadata({
    title: buildGamePlayTitle(game),
    description: buildGamePlayDescription(game),
    path: `/play/${game.slug}`,
    // OG 画像はルールページのものを共用
    ogImagePath: `/games/${game.slug}/opengraph-image`,
    noindex: !game.listed,
  });
}

export default async function PlayPage({ params }: Props) {
  const { slug } = await params;
  const game = getRegisteredGameBySlug(slug);
  if (!game) notFound();

  const Play = playComponents[slug];
  const rules = loadGameRules(slug, game);
  if (!rules) notFound();

  // 1局遊び終えた人に、次の1本を勧める（ソリティアは下の専用リンク）
  const nextGames = game.listed && Play && !isSolitaireGame(slug) ? getRelatedGames(game, 4) : [];

  return (
    <PlayPageShell game={game} rules={rules}>
      {Play ? (
        <OnlineMatchFrame><Play /></OnlineMatchFrame>
      ) : (
        <p className="text-fg-muted">このゲームのプレイ画面は準備中です。</p>
      )}
      {nextGames.length > 0 ? (
        <section aria-labelledby="next-games" className="mt-10 border-t border-surface-border pt-6">
          <h2 id="next-games" className="mb-3 text-lg font-bold">
            次に遊ぶなら
          </h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {nextGames.map((other) => (
              <li key={other.slug}>
                <Link
                  href={`/play/${other.slug}`}
                  className="flex h-full min-h-11 flex-col justify-center rounded-2xl border border-surface-border bg-surface-raised px-4 py-3 transition-colors hover:border-accent/60 hover:bg-surface-overlay motion-reduce:transition-none"
                >
                  <span className="text-sm font-bold text-fg">{other.title}</span>
                  <span className="mt-0.5 text-xs text-fg-muted">
                    {other.players}人・約{other.durationMinutes}分{other.cpu ? "・CPU対戦" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex flex-wrap gap-x-4 text-sm">
            <Link href={`/games/${slug}`} className="inline-flex min-h-11 items-center text-accent hover:underline">
              {game.title}のルールと遊び方
            </Link>
            <Link href={CATEGORY_INDEX_PATH} className="inline-flex min-h-11 items-center text-accent hover:underline">
              カテゴリからほかのゲームを探す
            </Link>
          </p>
        </section>
      ) : null}
      {game.listed && Play && isSolitaireGame(slug) ? (
        <nav
          aria-label="ソリティアの関連ページ"
          className="mt-8 flex flex-wrap gap-2 border-t border-surface-border pt-4"
        >
          <Link href={`/games/${slug}`} className="btn-secondary btn-md">
            ルールと遊び方
          </Link>
          <Link href={SOLO_CATEGORY_PATH} className="btn-secondary btn-md">
            1人で遊べるゲームを見る
          </Link>
        </nav>
      ) : null}
    </PlayPageShell>
  );
}

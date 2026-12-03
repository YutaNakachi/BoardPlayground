import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlayPageShell } from "@/components/play/PlayPageShell";
import { isSolitaireGame, SOLO_CATEGORY_PATH } from "@/lib/categories";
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

  return (
    <PlayPageShell game={game} rules={rules}>
      {Play ? (
        <Play />
      ) : (
        <p className="text-fg-muted">このゲームのプレイ実装は準備中です。</p>
      )}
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

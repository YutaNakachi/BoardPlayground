import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlayPageShell } from "@/components/play/PlayPageShell";
import { loadGameRules } from "@/lib/game-rules";
import { buildGamePlayDescription } from "@/lib/game-seo";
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
    title: `${game.title}を無料でプレイ（ブラウザ版）`,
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
        <p className="text-slate-400">このゲームのプレイ実装は準備中です。</p>
      )}
    </PlayPageShell>
  );
}

import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { GameCatalog } from "@/components/GameCatalog";
import { HomeAbout } from "@/components/home/HomeAbout";
import { HomeDailyRecommendations } from "@/components/home/HomeDailyRecommendations";
import { HomeExplore } from "@/components/home/HomeExplore";
import { HomeFaq } from "@/components/home/HomeFaq";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeNews } from "@/components/home/HomeNews";
import { HomeSeasonalFeature } from "@/components/home/HomeSeasonalFeature";
import { PageContainer } from "@/components/PageContainer";
import { SiteAnnouncementBar } from "@/components/SiteAnnouncementBar";
import { MIND_GAME_PATH, SOLO_CATEGORY_PATH, categoryPath } from "@/lib/categories";
import { getBuildCounts } from "@/lib/stats/build-counts";
import { jstToday } from "@/lib/stats/jst-date";
import { getAllGames } from "@/lib/games";
import { SITE_NAME } from "@/lib/site";
import { homePaths, localizedAlternates } from "@/lib/i18n";

const HOME_DESCRIPTION =
  "登録不要で、ブラウザからすぐにボードゲームを無料で遊べます。リバーシや五目並べなどのクラシックゲームとオリジナルゲームを、友だちとのオンライン対戦やCPU対戦で。スマホでも遊べます。";

/** ビルド時に作る。日付とプレイ数で変わる部分は、表示後にブラウザ側で最新にする（docs/cloudflare.md） */
export const dynamic = "force-static";

export const metadata: Metadata = {
  alternates: localizedAlternates("ja", homePaths),
  description: HOME_DESCRIPTION,
  // openGraph / twitter はレイアウトの値を丸ごと上書きするので共通項目も入れる
  openGraph: {
    type: "website",
    locale: "ja_JP",
    siteName: SITE_NAME,
    url: "/",
    images: ["/opengraph-image"],
    description: HOME_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    images: ["/opengraph-image"],
    description: HOME_DESCRIPTION,
  },
};

export default async function HomePage() {
  const builtOn = jstToday();
  const games = getAllGames();
  const playableGames = games.filter((game) => game.status === "playable");
  const playableSlugs = playableGames.map((game) => game.slug);
  const soloHref = playableGames.some((game) => game.playersMax === 1)
    ? SOLO_CATEGORY_PATH
    : playableGames.some((game) => game.cpu)
      ? categoryPath("cpu")
      : undefined;
  const initialPlayCounts = await getBuildCounts();

  return (
    <>
      <SiteAnnouncementBar builtOn={builtOn} />
      <PageContainer padding="home">
        <HomeHero playableSlugs={playableSlugs} soloHref={soloHref} />
        <HomeSeasonalFeature builtOn={builtOn} />
        <HomeDailyRecommendations games={games} builtOn={builtOn} />
        <Link
          href={MIND_GAME_PATH}
          className="mb-6 flex min-h-11 items-center gap-3 rounded-2xl border border-accent/40 bg-gradient-to-r from-accent/10 to-surface-raised px-4 py-3 hover:border-accent sm:mb-8 sm:px-6"
        >
          <span className="rounded-full bg-accent-strong px-3 py-1 text-xs font-bold text-white">特集</span>
          <span className="font-display font-bold sm:text-lg">頭脳戦・心理戦ゲーム</span>
          <span className="hidden text-sm text-fg-muted md:inline">漫画や小説で見たような駆け引きを、友だちと。</span>
          <span aria-hidden className="ml-auto text-xl text-accent">→</span>
        </Link>
        <GameCatalog games={games} initialPlayCounts={initialPlayCounts} />
        {/* 遊びたい人はヒーロー＋一覧からすぐ始められるよう、案内はカタログの下に置く */}
        <div className="mt-16 space-y-12 border-t border-surface-border pt-12 sm:mt-20 sm:space-y-14">
          <HomeAbout />
          <HomeExplore />
          <HomeNews builtOn={builtOn} />
          <HomeFaq />
        </div>
      </PageContainer>
    </>
  );
}

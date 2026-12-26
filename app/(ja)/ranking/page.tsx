import type { Metadata } from "next";
import { BackToHomeLink } from "@/components/BackToHomeLink";
import { PageContainer } from "@/components/PageContainer";
import { RankingTabs } from "@/components/RankingTabs";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildPageMetadata, itemListJsonLd } from "@/lib/seo";
import { SITE_NAME, SITE_RANKING_PATH } from "@/lib/site";
import { getBuildCounts } from "@/lib/stats/build-counts";
import { rankingFromCounts } from "@/lib/stats/ranking-data";

// canonical はクエリ（?period=）なしの /ranking に統一
export const metadata: Metadata = buildPageMetadata({
  title: "プレイ回数ランキング",
  description: `${SITE_NAME}のゲーム別プレイ回数ランキング。ゲーム開始時にカウントされ、日本時間（JST）基準で集計されます。`,
  path: SITE_RANKING_PATH,
});

/** ビルド時の全期間ランキングを入れて作り、最新の数字と ?period= は RankingTabs がブラウザ側で反映する */
export const dynamic = "force-static";

export default async function RankingPage() {
  const ranking = rankingFromCounts(await getBuildCounts());

  return (
    <PageContainer>
      <BackToHomeLink />
      <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight">プレイ回数ランキング</h1>
      <p className="mt-2 text-sm text-fg-muted">
        ゲームを始めるたびに1回と数えます（日本時間で集計）
      </p>

      <RankingTabs initialRanking={ranking} />

      {ranking.length > 0 ? (
        <JsonLd
          data={itemListJsonLd(
            "プレイ回数ランキング",
            ranking.map((entry) => ({
              name: entry.title,
              path: `/games/${entry.slug}`,
            }))
          )}
        />
      ) : null}
    </PageContainer>
  );
}

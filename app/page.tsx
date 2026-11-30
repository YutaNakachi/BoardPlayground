import { GameCatalog } from "@/components/GameCatalog";
import { HomeHero } from "@/components/home/HomeHero";
import { PageContainer } from "@/components/PageContainer";
import { SiteAnnouncementBar } from "@/components/SiteAnnouncementBar";
import { fetchGameCounts } from "@/lib/stats/game-counts";
import { getAllGames } from "@/lib/games";

export default async function HomePage() {
  const games = getAllGames();
  const playableSlugs = games
    .filter((game) => game.status === "playable")
    .map((game) => game.slug);
  const { counts: initialPlayCounts } = await fetchGameCounts();

  return (
    <>
      <SiteAnnouncementBar />
      <PageContainer padding="home">
        <HomeHero playableSlugs={playableSlugs} />
        <GameCatalog games={games} initialPlayCounts={initialPlayCounts} />
      </PageContainer>
    </>
  );
}

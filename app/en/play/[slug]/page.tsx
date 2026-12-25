import { PlayStatsProvider } from "@/components/PlayStatsProvider";
import { OnlineMatchFrame } from "@/components/play/shared/OnlineMatchFrame";
import { PlayPageShell } from "@/components/play/PlayPageShell";
import { playComponents } from "@/lib/play-registry";
import { englishGame, englishGameMetadata, englishGameParams } from "@/lib/i18n/english-game";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return englishGameParams();
}

export async function generateMetadata({ params }: Props) {
  return englishGameMetadata((await params).slug, "play");
}

export default async function EnglishPlay({ params }: Props) {
  const { slug } = await params;
  const { game, rules } = englishGame(slug);
  const Play = playComponents[slug];
  return (
    <PlayStatsProvider>
      <PlayPageShell game={game} rules={rules}>
        <OnlineMatchFrame><Play /></OnlineMatchFrame>
      </PlayPageShell>
    </PlayStatsProvider>
  );
}

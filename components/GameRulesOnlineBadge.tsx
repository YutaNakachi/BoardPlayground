"use client";

import { OnlineBadge } from "@/components/ui/Badge";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { isOnlineGame } from "@/lib/online/types";

type Props = { slug: string };

export function GameRulesOnlineBadge({ slug }: Props) {
  const { onlineEnabled } = usePlayStats();
  if (!onlineEnabled || !isOnlineGame(slug)) return null;
  return <OnlineBadge />;
}

"use client";

import { useEnglish } from "@/hooks/useEnglish";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";

export function PendingJoinConnecting({ spectator = false }: { spectator?: boolean }) {
  const en = useEnglish();
  return (
    <PlaySetupCard title={spectator ? (en ? "Watch game" : "観戦する") : (en ? "Join room" : "部屋に入る")} description={en ? "Connecting to the room…" : "部屋に接続しています…"}>
      <p className="text-sm text-fg-muted">{en ? "Please wait" : "しばらくお待ちください"}</p>
    </PlaySetupCard>
  );
}

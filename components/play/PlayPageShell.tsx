"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageContainer } from "@/components/PageContainer";
import { PlayCatalogLink } from "@/components/play/PlayCatalogLink";
import { PlayPageProvider, usePlayPage, type PlayModeInfo } from "@/components/play/PlayPageContext";
import { GameRulesOverlay } from "@/components/rules/GameRulesOverlay";
import { Badge } from "@/components/ui/Badge";
import type { GameRulesDocument } from "@/lib/game-rules";
import type { GameMeta } from "@/lib/games";

type Props = {
  game: GameMeta;
  rules: GameRulesDocument;
  children: React.ReactNode;
};

function SpectatorModeBadge({ children }: { children: React.ReactNode }) {
  const searchParams = useSearchParams();
  return searchParams.has("watch") ? <Badge variant="online">観戦</Badge> : children;
}

function PlayModeBadge({ mode, roomCode }: PlayModeInfo) {
  if (mode === "online") return <Badge variant="online">オンライン · {roomCode ?? "接続中"}</Badge>;
  if (mode === "cpu") return <Badge variant="cpu">CPU対戦</Badge>;
  return <Badge variant="local">ローカル対戦</Badge>;
}

function PlayPageShellInner({ game, rules, children }: Props) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const { playMode, setupNav } = usePlayPage();

  return (
    <PageContainer padding="compact">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <PlayCatalogLink />
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight">{game.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {setupNav.backToSetup ? (
            <button
              type="button"
              onClick={setupNav.backToSetup}
              className="btn-secondary btn-sm rounded-full"
            >
              はじめから
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="btn-secondary btn-sm rounded-full"
          >
            ルール
          </button>
          <Suspense fallback={<PlayModeBadge {...playMode} />}>
            <SpectatorModeBadge><PlayModeBadge {...playMode} /></SpectatorModeBadge>
          </Suspense>
        </div>
      </div>

      <Suspense fallback={null}>{children}</Suspense>

      <GameRulesOverlay
        rules={rules}
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
      />
    </PageContainer>
  );
}

export function PlayPageShell({ game, rules, children }: Props) {
  return (
    <PlayPageProvider gameSlug={game.slug}>
      <PlayPageShellInner game={game} rules={rules}>
        {children}
      </PlayPageShellInner>
    </PlayPageProvider>
  );
}

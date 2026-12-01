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

const HEADER_BUTTON_CLASS =
  "btn-secondary min-h-11 min-w-11 gap-1.5 rounded-full px-3 text-xs sm:min-h-10 sm:min-w-0 sm:px-4 sm:text-sm";

function RestartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
    </svg>
  );
}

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
    <PageContainer padding="play">
      <div className="mb-3 sm:mb-6">
        <div className="flex items-center justify-between gap-3">
          <PlayCatalogLink className="inline-flex min-h-8 items-center text-xs text-fg-muted transition hover:text-white sm:text-sm" />
          {setupNav.isSetupScreen && playMode.mode !== "online" ? null : (
            <Suspense fallback={<PlayModeBadge {...playMode} />}>
              <SpectatorModeBadge><PlayModeBadge {...playMode} /></SpectatorModeBadge>
            </Suspense>
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-balance font-display text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">
            {game.title}
          </h1>
          <div className="flex shrink-0 items-center gap-2">
            {setupNav.backToSetup ? (
              <button
                type="button"
                onClick={setupNav.backToSetup}
                className={HEADER_BUTTON_CLASS}
              >
                <RestartIcon />
                {/* 375px ではアイコンのみ（タイトルを1行に収める） */}
                <span className="sr-only min-[420px]:not-sr-only">はじめから</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className={HEADER_BUTTON_CLASS}
              aria-haspopup="dialog"
            >
              <BookIcon />
              <span className="sr-only min-[420px]:not-sr-only">ルール</span>
            </button>
          </div>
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

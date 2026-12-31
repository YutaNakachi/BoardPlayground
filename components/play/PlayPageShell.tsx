"use client";

import { useEnglish } from "@/hooks/useEnglish";
import { Fragment, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageContainer } from "@/components/PageContainer";
import { PlayCatalogLink } from "@/components/play/PlayCatalogLink";
import { PlayPageProvider, usePlayPage, type PlayModeInfo } from "@/components/play/PlayPageContext";
import { GameRulesOverlay } from "@/components/rules/GameRulesOverlay";
import { Badge } from "@/components/ui/Badge";
import { useSfxEnabled, useSfxUnlock } from "@/hooks/useSfx";
import type { GameRulesDocument } from "@/lib/game-rules";
import type { GameMeta } from "@/lib/games";

type Props = {
  game: GameMeta;
  rules: GameRulesDocument;
  children: React.ReactNode;
};

const HEADER_BUTTON_CLASS =
  "btn-secondary min-h-11 min-w-11 gap-1.5 rounded-full px-3 text-xs sm:min-h-10 sm:min-w-0 sm:px-4 sm:text-sm";

/** アイコンだけのヘッダーボタン（効果音 ON/OFF） */
const HEADER_ICON_BUTTON_CLASS =
  "btn-secondary min-h-11 min-w-11 rounded-full px-0 text-xs sm:min-h-10 sm:min-w-10 sm:text-sm";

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

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      {muted ? (
        <>
          <path d="m16 9 5 6" />
          <path d="m21 9-5 6" />
        </>
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        </>
      )}
    </svg>
  );
}

/** 効果音 ON/OFF（端末に保存） */
function SfxToggleButton() {
  const en = useEnglish();
  const [enabled, setEnabled] = useSfxEnabled();
  return (
    <button
      type="button"
      onClick={() => setEnabled(!enabled)}
      className={`${HEADER_ICON_BUTTON_CLASS} ${enabled ? "" : "text-fg-subtle"}`}
      aria-pressed={enabled}
      title={enabled ? (en ? "Sound on" : "効果音：オン") : (en ? "Sound off" : "効果音：オフ")}
    >
      <SpeakerIcon muted={!enabled} />
      <span className="sr-only">{en ? "Sound effects" : "効果音"}</span>
    </button>
  );
}

function SpectatorModeBadge({ children }: { children: React.ReactNode }) {
  const en = useEnglish();
  const searchParams = useSearchParams();
  return searchParams.has("watch") ? <Badge variant="online">{en ? "Watching" : "観戦"}</Badge> : children;
}

function PlayModeBadge({ mode, roomCode }: PlayModeInfo) {
  const en = useEnglish();
  if (mode === "online") return <Badge variant="online">{en ? "Online ·" : "オンライン ·"} {roomCode ?? (en ? "Connecting" : "接続中")}</Badge>;
  if (mode === "cpu") return <Badge variant="cpu">{en ? "vs CPU" : "CPU対戦"}</Badge>;
  return <Badge variant="local">{en ? "Local" : "ローカル対戦"}</Badge>;
}

function PlayPageShellInner({ game, rules, children }: Props) {
  const en = useEnglish();
  const [rulesOpen, setRulesOpen] = useState(false);
  const { playMode, setupNav } = usePlayPage();
  useSfxUnlock();

  return (
    <PageContainer padding="play">
      <div className="mb-3 sm:mb-6">
        <div className="flex items-center justify-between gap-3">
          <PlayCatalogLink className="inline-flex min-h-8 items-center text-xs text-fg-muted transition hover:text-white sm:text-sm" />
          {setupNav.isSetupScreen && playMode.mode !== "online" ? null : en && game.playersMax === 1 ? (
            <Badge variant="local">Solo</Badge>
          ) : (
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
            <SfxToggleButton />
            {setupNav.backToSetup ? (
              <button
                type="button"
                onClick={setupNav.backToSetup}
                className={HEADER_BUTTON_CLASS}
              >
                <RestartIcon />
                {/* 375px ではアイコンのみ（タイトルを1行に収める） */}
                <span className="sr-only min-[420px]:not-sr-only">{en ? "Restart" : "はじめから"}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className={HEADER_BUTTON_CLASS}
              aria-haspopup="dialog"
            >
              <BookIcon />
              <span className="sr-only min-[420px]:not-sr-only">{en ? "Rules" : "ルール"}</span>
            </button>
          </div>
        </div>
      </div>

      <Suspense fallback={null}><RoomBoundary>{children}</RoomBoundary></Suspense>

      <GameRulesOverlay
        rules={rules}
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
      />
    </PageContainer>
  );
}

// 同一ゲームで部屋だけが変わっても、旧盤面・購読・入力中の手を持ち越さない。
// 作成直後にURLへコードを付けるだけのときは、確保済みの席を保持する。
function RoomBoundary({ children }: Pick<Props, "children">) {
  const params = useSearchParams();
  const watch = params.get("watch");
  const key = watch !== null ? "watch:" + watch : params.get("room");
  const [route, setRoute] = useState({ key, generation: 0 });
  if (key !== route.key) {
    setRoute({ key, generation: route.generation + (key !== null && (route.key !== null || watch !== null) ? 1 : 0) });
  }
  return <Fragment key={route.generation}>{children}</Fragment>;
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

"use client";

import Link from "@/components/AppLink";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { releaseBodyScrollLock } from "@/lib/body-scroll-lock";
import { useCatalogSidebar } from "@/components/CatalogSidebarContext";
import { JoinRoomModal } from "@/components/JoinRoomModal";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { countSidebarFilters } from "@/lib/games";
import { OPEN_JOIN_ROOM_EVENT } from "@/lib/join-room-events";
import { SiteBrand } from "@/components/SiteBrand";
import { LanguageLink } from "@/components/LanguageLink";
import { SITE_GUTTER_CLASS, SITE_MAX_WIDTH_CLASS } from "@/lib/site-layout";
import {
  SITE_CONTACT_PATH,
  SITE_GUIDE_PATH,
  SITE_NAME,
  SITE_RANKING_PATH,
} from "@/lib/site";

function MenuIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className="text-current"
    >
      <path
        d="M3 5.5h14M3 10h14M3 14.5h14"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function JoinRoomIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className="block shrink-0 text-current"
    >
      <path
        d="M15.5 4.5v11M9 4.5h6.5M9 15.5h6.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 14.5V6.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12.25" cy="10" r="0.7" fill="currentColor" />
      <path
        d="M3.5 10H8.5M8.5 10l-2-2M8.5 10l-2 2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GuideIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className="block shrink-0 text-current"
    >
      <circle cx="10" cy="10" r="6.75" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M8 8.25c0-1.1.9-2 2-2s2 .9 2 2c0 .85-.55 1.28-1.1 1.68-.47.34-.9.66-.9 1.32"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 14.25h.01"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ContactIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className="text-current"
    >
      <path
        d="M4 6.5 10 11l6-4.5M4 6.5h12V14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RankingIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className="text-current"
    >
      <path
        d="M5 16V9M10 16V5M15 16v-4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M3.5 16h13"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** タップ領域 44px。xl 以上はテキストラベルを表示（それ未満はツールチップ） */
const headerActionClass =
  "group relative inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border text-fg/85 transition hover:border-accent/40 hover:text-white xl:px-3.5";

/** モバイルでは隠す（フッターにリンクあり） */
const headerSecondaryClass = "max-sm:hidden";

function HeaderLabel({ children }: { children: string }) {
  return (
    <span className="hidden whitespace-nowrap text-sm font-medium xl:inline">
      {children}
    </span>
  );
}

const headerTooltipBaseClass =
  "pointer-events-none absolute top-full z-50 mt-2 whitespace-nowrap xl:hidden rounded-lg border border-surface-border bg-surface-raised px-2.5 py-1 text-xs font-medium text-fg opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100";

function headerTooltipPositionClass(align: "center" | "end") {
  return align === "end"
    ? "right-0 left-auto translate-x-0"
    : "left-1/2 -translate-x-1/2";
}

function HeaderTooltip({
  label,
  align = "center",
}: {
  label: string;
  align?: "center" | "end";
}) {
  return (
    <span
      className={`${headerTooltipBaseClass} ${headerTooltipPositionClass(align)}`}
    >
      {label}
    </span>
  );
}

function headerNavLinkClass(active: boolean) {
  return `${headerActionClass} ${
    active
      ? "border-accent/50 bg-accent/20 text-white"
      : "border-surface-border bg-surface-raised/60"
  }`;
}

export function Header() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const { open, toggleSidebar, filters } = useCatalogSidebar();
  const { onlineEnabled } = usePlayStats();
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinModalKey, setJoinModalKey] = useState(0);
  const [joinNavSlug, setJoinNavSlug] = useState<string | null>(null);
  const filterCount = isHome ? countSidebarFilters(filters) : 0;

  const joinNavArrived = useMemo(() => {
    if (!joinNavSlug) return false;
    const playPath = `/play/${joinNavSlug}`;
    return pathname === playPath || pathname.startsWith(`${playPath}/`);
  }, [joinNavSlug, pathname]);

  const openJoinRoom = useCallback(() => {
    setJoinModalKey((k) => k + 1);
    setJoinOpen(true);
  }, []);

  useEffect(() => {
    window.addEventListener(OPEN_JOIN_ROOM_EVENT, openJoinRoom);
    return () => window.removeEventListener(OPEN_JOIN_ROOM_EVENT, openJoinRoom);
  }, [openJoinRoom]);

  const finishJoinNavigation = useCallback(() => {
    setJoinNavSlug(null);
    setJoinOpen(false);
  }, []);

  useEffect(() => {
    releaseBodyScrollLock();
  }, [pathname]);

  useEffect(() => {
    if (!joinNavSlug || !joinNavArrived) return;
    queueMicrotask(() => {
      finishJoinNavigation();
    });
  }, [joinNavSlug, joinNavArrived, finishJoinNavigation]);

  return (
    <>
      <header className="sticky top-0 z-40 overflow-visible border-b border-surface-border bg-surface/85 backdrop-blur-md">
        <div
          className={`${SITE_MAX_WIDTH_CLASS} ${SITE_GUTTER_CLASS} flex h-14 items-center gap-1.5 sm:gap-3`}
        >
          {isHome ? (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={open}
              aria-controls="site-sidebar"
              className="relative -ml-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-fg/85 transition hover:bg-surface-raised hover:text-white"
              aria-label="検索・絞り込みメニューを開く"
            >
              <MenuIcon />
              {filterCount > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-strong px-1 text-[10px] font-semibold text-white">
                  {filterCount}
                </span>
              ) : null}
            </button>
          ) : null}

          <Link
            href="/"
            className={`flex min-w-0 items-center overflow-hidden ${isHome ? "min-w-0 flex-1 sm:flex-none" : ""}`}
            aria-label={`${SITE_NAME} トップ`}
          >
            <SiteBrand variant="header" />
          </Link>

          <div className="ml-auto flex shrink-0 items-center gap-1 overflow-visible sm:gap-1.5">
            <LanguageLink to="en" />
            {onlineEnabled ? (
              <button
                type="button"
                onClick={openJoinRoom}
                className={`${headerActionClass} border-surface-border bg-surface-raised/60`}
                aria-label="部屋に入る"
              >
                <JoinRoomIcon />
                <HeaderLabel>部屋に入る</HeaderLabel>
                <HeaderTooltip label="部屋に入る" />
              </button>
            ) : null}
            <Link
              href={SITE_RANKING_PATH}
              aria-current={pathname === SITE_RANKING_PATH ? "page" : undefined}
              className={headerNavLinkClass(pathname === SITE_RANKING_PATH)}
              aria-label="プレイ回数ランキング"
            >
              <RankingIcon />
              <HeaderLabel>ランキング</HeaderLabel>
              <HeaderTooltip label="ランキング" />
            </Link>
            <Link
              href={SITE_CONTACT_PATH}
              aria-current={pathname === SITE_CONTACT_PATH ? "page" : undefined}
              className={`${headerNavLinkClass(pathname === SITE_CONTACT_PATH)} ${headerSecondaryClass}`}
              aria-label="お問い合わせ"
            >
              <ContactIcon />
              <HeaderLabel>お問い合わせ</HeaderLabel>
              <HeaderTooltip label="お問い合わせ" />
            </Link>
            <Link
              href={SITE_GUIDE_PATH}
              aria-current={pathname === SITE_GUIDE_PATH ? "page" : undefined}
              className={`${headerNavLinkClass(pathname === SITE_GUIDE_PATH)} ${headerSecondaryClass}`}
              aria-label="このサイトについて"
            >
              <GuideIcon />
              <HeaderLabel>このサイトについて</HeaderLabel>
              <HeaderTooltip label="このサイトについて" align="end" />
            </Link>
          </div>
        </div>
      </header>
      <JoinRoomModal
        key={joinModalKey}
        open={joinOpen}
        connectingToSlug={joinNavSlug}
        onJoinNavigate={setJoinNavSlug}
        onClose={() => {
          setJoinOpen(false);
          setJoinNavSlug(null);
        }}
      />
    </>
  );
}

"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CatalogFilterPanel } from "@/components/CatalogFilterPanel";
import { useCatalogSidebar } from "@/components/CatalogSidebarContext";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useFocusTrap } from "@/hooks/useFocusTrap";

export function SiteSidebar() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const { open, closeSidebar, filters, setFilters, clearFilters, games } =
    useCatalogSidebar();
  const { onlineEnabled } = usePlayStats();
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    closeSidebar();
  }, [pathname, closeSidebar]);

  useFocusTrap(panelRef, open && isHome, { onEscape: closeSidebar });

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  if (!isHome) return null;

  return (
    <>
      {/* 背景クリックで閉じる（キーボードは閉じるボタン / Escape） */}
      <div
        aria-hidden
        onClick={closeSidebar}
        className={`fixed inset-0 z-50 bg-black/60 transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        ref={panelRef}
        id="site-sidebar"
        role="dialog"
        aria-modal={open ? true : undefined}
        aria-labelledby="site-sidebar-title"
        inert={!open}
        className={`fixed left-0 top-0 z-50 flex h-dvh max-h-dvh w-72 max-w-[85vw] flex-col overflow-hidden border-r border-surface-border bg-surface shadow-xl transition-transform duration-300 ease-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-surface-border py-2 pl-4 pr-2">
          <h2 id="site-sidebar-title" className="text-sm font-semibold">
            検索・絞り込み
          </h2>
          <button
            type="button"
            onClick={closeSidebar}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 text-sm text-fg-muted transition hover:bg-surface-raised hover:text-white"
            aria-label="検索・絞り込みメニューを閉じる"
          >
            閉じる
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <CatalogFilterPanel
            games={games}
            filters={filters}
            onChange={setFilters}
            onClear={clearFilters}
            onlineEnabled={onlineEnabled}
          />
        </div>
      </aside>
    </>
  );
}

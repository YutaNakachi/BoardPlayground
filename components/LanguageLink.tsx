"use client";

import { usePathname } from "next/navigation";
import { translatedPaths, locales, type Locale } from "@/lib/i18n";

export function LanguageLink({ to }: { to: Locale }) {
  const target = locales[to];
  const path = usePathname().replace(/^\/en(?=\/|$)/, "");
  const paths = translatedPaths(path);
  const href = paths?.[to] ?? target.home;
  return (
    <a
      href={href}
      onClick={event => {
        if (paths && path.startsWith("/play/")) {
          const query = new URLSearchParams(window.location.search);
          const room = query.get("room");
          const watch = query.get("watch");
          const params = new URLSearchParams();
          if (watch) params.set("watch", watch);
          else if (room) params.set("room", room);
          if (params.size) event.currentTarget.href = `${href}?${params}`;
        }
      }}
      hrefLang={to}
      lang={to}
      aria-label={paths ? target.label : to === "en" ? "English home" : "日本語トップ"}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-surface-border bg-surface-raised px-2 text-sm font-semibold text-fg hover:border-accent"
    >
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="hidden size-4 sm:block">
        <circle cx="12" cy="12" r="9" />
        <ellipse cx="12" cy="12" rx="4" ry="9" />
        <path d="M3 12h18" />
      </svg>
      <span className="sm:hidden">{to === "ja" ? target.label : "EN"}</span>
      <span className="hidden sm:inline">{target.label}</span>
    </a>
  );
}

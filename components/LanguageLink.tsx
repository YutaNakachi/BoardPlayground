import { locales, type Locale } from "@/lib/i18n";

export function LanguageLink({ to }: { to: Locale }) {
  const target = locales[to];
  return (
    <a
      href={target.home}
      hrefLang={to}
      lang={to}
      aria-label={to === "en" ? "English home" : "日本語トップ"}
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

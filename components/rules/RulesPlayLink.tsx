"use client";

import Link from "@/components/AppLink";
import type { ReactNode } from "react";

type Props = {
  slug: string;
  locale?: "ja" | "en";
  trackClick: boolean;
  className: string;
  children: ReactNode;
};

export function RulesPlayLink({ slug, locale = "ja", trackClick, className, children }: Props) {
  function recordClick() {
    if (!trackClick) return;

    void fetch("/api/stats/rule-play-click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
      credentials: "omit",
      keepalive: true,
    }).catch(() => {});
  }

  return (
    <Link
      href={`${locale === "en" ? "/en" : ""}/play/${slug}`}
      className={className}
      onClick={recordClick}
      onAuxClick={(event) => {
        if (event.button === 1) recordClick();
      }}
    >
      {children}
    </Link>
  );
}

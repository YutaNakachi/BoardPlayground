"use client";

import { Analytics, type BeforeSend } from "@vercel/analytics/next";

const stripUrlParameters: BeforeSend = (event) => {
  // 対戦・観戦の部屋コードなど、URL のパラメーターを計測に含めない。
  const url = new URL(event.url, window.location.origin);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.href };
};

export function SiteAnalytics() {
  return <Analytics beforeSend={stripUrlParameters} />;
}

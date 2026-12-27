"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { consentKey, disableAnalytics, productionAnalytics, trackPage } from "@/lib/ga4";

type Choice = "yes" | "no" | "ask";

export function AnalyticsConsent({ en = false }: { en?: boolean }) {
  const path = usePathname();
  const [choice, setChoice] = useState<Choice>();
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!productionAnalytics()) return;
    function read() {
      try {
        const value = localStorage.getItem(consentKey);
        setChoice(value === "yes" || value === "no" ? value : "ask");
      } catch { setChoice("ask"); }
    }
    read();
    window.addEventListener("storage", read);
    window.addEventListener("pageshow", read);
    return () => {
      window.removeEventListener("storage", read);
      window.removeEventListener("pageshow", read);
    };
  }, []);
  useEffect(() => {
    if (choice === "yes") trackPage();
    else if (choice) disableAnalytics();
  }, [choice, path]);

  function save(value: Choice) {
    try { localStorage.setItem(consentKey, value); } catch { /* このタブだけ反映 */ }
    setChoice(value);
    setEditing(false);
  }
  if (!choice) return null;
  if (choice !== "ask" && !editing) {
    return <button type="button" className="min-h-11 text-sm underline" onClick={() => setEditing(true)}>
      {en ? "Analytics settings" : "アクセス解析の設定"}
    </button>;
  }
  const floating = !path.includes("/play/") && !editing;
  return (
    <aside className={`mx-auto max-w-xl space-y-3 rounded-2xl border border-surface-border bg-surface-raised p-4 text-left text-sm leading-6 text-fg shadow-lg ${floating ? "fixed inset-x-3 bottom-3 z-40" : "my-3"}`}>
      <p>{en
        ? "May we use cookies to measure visits and game activity? You can play without agreeing and change your choice in the footer."
        : "サイトの改善のため、Cookieを使って訪問やゲームの利用状況を分析してもよいですか？ 同意しなくても遊べます。設定はページ下部で変更できます。"}{" "}
        <Link href="/privacy" prefetch={false} className="underline">{en ? "Privacy policy (Japanese)" : "プライバシーポリシー"}</Link>
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-secondary btn-sm min-h-11" onClick={() => save("no")}>{en ? "Decline" : "同意しない"}</button>
        <button type="button" className="btn-secondary btn-sm min-h-11" onClick={() => save("yes")}>{en ? "Allow" : "同意する"}</button>
      </div>
    </aside>
  );
}

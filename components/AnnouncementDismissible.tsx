"use client";

import { useEffect, useState, type ReactNode } from "react";

const STORAGE_KEY = "bp_dismissed_announcements";
/** 古い ID が溜まり続けないよう上限を設ける */
const MAX_STORED_IDS = 50;

function readDismissed(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function writeDismissed(ids: string[]) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(ids.slice(-MAX_STORED_IDS)),
    );
  } catch {
    // ストレージ不可（プライベートモード等）は今回の表示だけ閉じる
  }
}

type Props = {
  /** 表示中のお知らせ ID。すべて閉じ済みなら帯ごと出さない */
  ids: string[];
  className?: string;
  innerClassName?: string;
  children: ReactNode;
};

/** お知らせ帯の外枠 + 閉じるボタン。閉じた ID は localStorage に記録する */
export function AnnouncementDismissible({
  ids,
  className = "",
  innerClassName = "",
  children,
}: Props) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const dismissed = new Set(readDismissed());
    if (ids.length > 0 && ids.every((id) => dismissed.has(id))) {
      // 初回描画はサーバーと揃えて表示し、閉じ済みならマウント後に隠す
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHidden(true);
    }
  }, [ids]);

  if (hidden) return null;

  function dismiss() {
    const current = readDismissed();
    writeDismissed([...current.filter((id) => !ids.includes(id)), ...ids]);
    setHidden(true);
  }

  return (
    <section role="region" aria-label="お知らせ" className={className}>
      <div className={innerClassName}>
        {children}
        <button
          type="button"
          onClick={dismiss}
          aria-label="お知らせを閉じる"
          className="-my-2 -mr-2 ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-muted transition hover:bg-white/5 hover:text-white"
        >
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path
              d="M5 5l10 10M15 5 5 15"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </section>
  );
}

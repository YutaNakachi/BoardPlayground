"use client";

import { startTransition, useCallback, useEffect, useState } from "react";
import { selectableClass } from "@/lib/chip-styles";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { RankingList } from "@/components/RankingList";
import type { RankingEntry } from "@/lib/stats/ranking-data";
import type { RankingPeriod } from "@/lib/stats/jst-date";

const PERIODS: { key: RankingPeriod; label: string }[] = [
  { key: "day", label: "日間" },
  { key: "week", label: "週間" },
  { key: "month", label: "月間" },
  { key: "all", label: "全期間" },
];

type RankingByPeriod = Partial<Record<RankingPeriod, RankingEntry[]>>;

async function fetchPeriod(period: RankingPeriod): Promise<RankingEntry[]> {
  const res = await fetch(`/api/stats/ranking?period=${period}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { ranking?: RankingEntry[] };
  return data.ranking ?? [];
}

/** initialRanking はビルド時の全期間ランキング。表示後に最新の数字へ差し替える */
export function RankingTabs({ initialRanking }: { initialRanking: RankingEntry[] }) {
  const { statsEnabled, backendLoading } = usePlayStats();
  const [period, setPeriod] = useState<RankingPeriod>("all");
  const [rankings, setRankings] = useState<RankingByPeriod>(
    initialRanking.length > 0 ? { all: initialRanking } : {}
  );
  const [failed, setFailed] = useState<Partial<Record<RankingPeriod, boolean>>>({});

  const load = useCallback(async (target: RankingPeriod) => {
    setFailed((prev) => ({ ...prev, [target]: false }));
    try {
      const next = await fetchPeriod(target);
      setRankings((prev) => ({ ...prev, [target]: next }));
    } catch {
      setFailed((prev) => ({ ...prev, [target]: true }));
    }
  }, []);

  useEffect(() => {
    // ページは作り置きなので、?period= は開いたあとに反映する
    const requested = new URLSearchParams(window.location.search).get("period");
    const found = PERIODS.find((p) => p.key === requested);
    startTransition(() => {
      if (found) setPeriod(found.key);
      for (const { key } of PERIODS) void load(key);
    });
  }, [load]);

  const ranking = rankings[period];
  const loading = !ranking && !failed[period];

  function selectPeriod(next: RankingPeriod) {
    setPeriod(next);
    if (failed[next]) void load(next);
  }

  if (!backendLoading && !statsEnabled) {
    return (
      <p className="text-fg-muted">ランキングは現在利用できません。時間をおいてもう一度お試しください。</p>
    );
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap gap-2" role="tablist">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            role="tab"
            aria-selected={period === p.key}
            onClick={() => selectPeriod(p.key)}
            className={`inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-medium leading-none transition disabled:opacity-70 ${selectableClass(
              period === p.key,
            )}`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div
        className={`mt-8 transition-opacity duration-150 ${loading ? "opacity-60" : "opacity-100"}`}
        aria-busy={loading}
      >
        {ranking ? (
          <RankingList ranking={ranking} />
        ) : (
          <p className="text-fg-muted">{loading ? "読み込み中…" : "ランキングを読み込めませんでした。"}</p>
        )}
      </div>
    </>
  );
}

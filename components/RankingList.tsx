import Link from "@/components/AppLink";
import { formatPlayCount } from "@/lib/format-play-count";
import type { RankingEntry } from "@/lib/stats/ranking-data";

type Props = { ranking: RankingEntry[] };

export function RankingList({ ranking }: Props) {
  if (ranking.length === 0) {
    return <p className="text-fg-muted">まだプレイデータがありません。</p>;
  }

  return (
    <ol className="divide-y divide-surface-border rounded-2xl border border-surface-border bg-surface-raised">
      {ranking.map((entry) => (
        <li key={entry.slug} className="flex items-center gap-4 px-5 py-4">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
              entry.rank <= 3
                ? "bg-accent/30 text-accent"
                : "bg-surface-overlay text-fg-muted"
            }`}
          >
            {entry.rank}
          </span>
          <div className="min-w-0 flex-1">
            <Link
              href={`/play/${entry.slug}`}
              className="font-medium text-white hover:text-accent"
            >
              {entry.title}
            </Link>
          </div>
          <span className="shrink-0 text-sm text-fg-muted">
            {formatPlayCount(entry.playCount)}回
          </span>
        </li>
      ))}
    </ol>
  );
}

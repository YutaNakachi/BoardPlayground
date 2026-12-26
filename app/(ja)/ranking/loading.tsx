import { BackToHomeLink } from "@/components/BackToHomeLink";
import { PageContainer } from "@/components/PageContainer";

export default function RankingLoading() {
  return (
    <PageContainer>
      <BackToHomeLink />
      <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight">プレイ回数ランキング</h1>
      <p className="mt-2 text-sm text-fg-muted">
        ゲームを始めるたびに1回と数えます（日本時間で集計）
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        {["日間", "週間", "月間", "全期間"].map((label) => (
          <span
            key={label}
            className="inline-flex min-h-9 items-center rounded-full bg-surface-overlay px-4 text-sm text-fg-subtle ring-1 ring-surface-border"
          >
            {label}
          </span>
        ))}
      </div>
      <div className="mt-8 space-y-3" aria-busy="true" aria-label="ランキングを読み込み中">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="h-12 animate-pulse rounded-xl motion-reduce:animate-none bg-surface-raised ring-1 ring-surface-border"
          />
        ))}
      </div>
    </PageContainer>
  );
}

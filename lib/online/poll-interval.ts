/**
 * オンライン対戦の「念のための確認」の間隔。
 * 相手の手・参加・準備は Realtime の合図で届く。確認は取りこぼしの保険なので、
 * Realtime がつながっている間はゆっくり、つながっていない間は速くする。
 * （Cloudflare の無料枠は1日 10 万リクエスト。以前は 0.4〜2.5 秒ごとに確認していた）
 */
export type PollCondition = {
  phase: "waiting" | "playing" | "finished";
  realtimeReady: boolean;
  /** 別のタブを見ている・画面を閉じている */
  hidden: boolean;
  /** 局面（待機・対局・終局）・接続・表示のどれかが最後に変わってからの時間 */
  idleMs: number;
};

/** 待機中・終局後のまま放置されたとみなすまでの時間 */
export const POLL_IDLE_AFTER_MS = 10 * 60_000;

/** つながった直後は DB の変更通知がまだ届かないことがあるので、この間は速く確認する */
export const REALTIME_SETTLE_MS = 10_000;

export function pollIntervalMs({ phase, realtimeReady, hidden, idleMs }: PollCondition): number {
  const abandoned = phase !== "playing" && idleMs >= POLL_IDLE_AFTER_MS;
  const settled = realtimeReady && idleMs >= REALTIME_SETTLE_MS;
  if (settled || (realtimeReady && hidden)) return hidden || abandoned ? 30_000 : 5_000;
  if (hidden || abandoned) return 10_000;
  return phase === "playing" ? 1_500 : 1_000;
}

/**
 * 合図を受けて取り直す。取得に失敗したときや、知らされた版にまだ届かないときは、
 * 次の定期確認を待たずに少し置いてやり直す。
 */
export async function refreshUntilVersion({
  refresh,
  reached,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: {
  refresh: () => Promise<unknown>;
  reached: () => boolean;
  wait?: (ms: number) => Promise<unknown>;
}): Promise<void> {
  await refresh();
  for (const delay of [250, 500, 1000]) {
    if (reached()) return;
    await wait(delay);
    if (reached()) return;
    await refresh();
  }
}

import { SITE_URL } from "@/lib/site";
import { fetchGameCounts } from "@/lib/stats/game-counts";

/**
 * ビルド時に作るページへ入れておくプレイ数。最初の並び順のためのもので、最新の数字は表示後にブラウザが取り直す。
 * Cloudflare のビルドにはデータベースの秘密の鍵がないので、公開中のサイトの API から取る。
 * 取れなくてもビルドは止めない（最初だけ名前順になる）。
 */
async function loadBuildCounts(): Promise<Record<string, number>> {
  const direct = await fetchGameCounts();
  if (direct.enabled) return direct.counts;
  try {
    const res = await fetch(`${SITE_URL}/api/stats/games`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { counts?: Record<string, number> };
    return data.counts ?? {};
  } catch (e) {
    console.warn("[stats/build-counts]", e instanceof Error ? e.message : e);
    return {};
  }
}

let cached: Promise<Record<string, number>> | undefined;

export function getBuildCounts(): Promise<Record<string, number>> {
  return (cached ??= loadBuildCounts());
}

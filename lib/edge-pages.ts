/**
 * Cloudflare の入口（cloudflare/worker.mjs）で、Next.js を動かさずに返すものの判定。
 * - ビルド時に作ったページ: 静的アセットに置いたファイルをそのまま返す
 * - プレイ数など: 返事を1分だけ使い回す
 */
type PageMeta = { status?: number; headers?: Record<string, string>; postponed?: unknown; segmentPaths?: unknown };
export type PageKind = "html" | "rsc";

/** ビルド結果に付くヘッダーのうち、入口が付け直すもの・外へ出さないもの */
const KNOWN_META_HEADERS = new Set(["x-nextjs-stale-time", "x-nextjs-prerender", "x-next-cache-tags"]);
const STALE_TIME = "300";

/** 特別な扱いが要らないページだけを対象にする。それ以外は OpenNext に任せる */
export function canServeStatically(meta: PageMeta): boolean {
  const headers = meta.headers ?? {};
  return (
    (meta.status ?? 200) === 200 &&
    meta.postponed === undefined &&
    meta.segmentPaths === undefined &&
    (headers["x-nextjs-stale-time"] ?? STALE_TIME) === STALE_TIME &&
    Object.keys(headers).every((name) => KNOWN_META_HEADERS.has(name))
  );
}

export function nextPageFile(path: string): string {
  return path === "/" ? "/index" : path;
}

/** /cdn-cgi/ の下は外から直接開けないので、同じ内容のページが別の URL で見えることがない */
export function pageAssetPath(buildId: string, path: string, kind: PageKind): string {
  return `/cdn-cgi/_pages/${buildId}/${kind}${nextPageFile(path)}.page`;
}

/** そのまま返せるリクエストなら、html と rsc（サイト内の移動・先読み用）のどちらを返すか */
export function staticPageKind(request: Pick<Request, "method" | "headers">): PageKind | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const { headers } = request;
  if (headers.has("next-action") || headers.has("next-router-segment-prefetch") || headers.has("x-prerender-revalidate")) return null;
  return headers.get("rsc") === "1" ? "rsc" : "html";
}

export function staticPageHeaders(kind: PageKind): Record<string, string> {
  return {
    "content-type": kind === "rsc" ? "text/x-component" : "text/html; charset=utf-8",
    // 古いページが更新後に削除された CSS / JS を参照しないようにする。
    // ビルド別に保存した内部アセットと、ハッシュ付きの静的ファイルには影響しない。
    "cache-control": "no-store",
    vary: "RSC, Next-Router-State-Tree, Next-Router-Prefetch, Next-Router-Segment-Prefetch, Next-Url",
    "x-nextjs-prerender": "1",
    "x-nextjs-stale-time": STALE_TIME,
    "x-page-source": "static",
  };
}

/** 使い回してよい API なら保存に使う URL。関係のないクエリは落とし、使い回しをすり抜けられないようにする */
export function sharedApiKey(request: Pick<Request, "method" | "url">): string | null {
  if (request.method !== "GET") return null;
  const { origin, pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/stats/games" || pathname === "/api/status") return origin + pathname;
  if (pathname === "/api/stats/ranking") {
    const period = searchParams.get("period");
    if (period === null) return origin + pathname;
    if (["day", "week", "month", "all"].includes(period)) return `${origin}${pathname}?period=${period}`;
  }
  return null;
}

export function isShareable(response: Pick<Response, "status" | "headers">): boolean {
  return response.status === 200 && /\bs-maxage=[1-9]/.test(response.headers.get("cache-control") ?? "");
}

// Cloudflare Workers の入口。無料プランは CPU 時間が 10ms までなので、次のものは Next.js を動かさずに返す（docs/cloudflare.md）。
// - ビルド時に作ったページ: 静的アセットのファイルをそのまま返す
// - サイトにない URL: 作り置きの 404 ページ
// - プレイ数・ランキング・稼働状況: 返事を1分だけ使い回す
import openNext from "../.open-next/worker.js";
import site from "../.open-next/known-routes.json";
import { createRouteMatcher, NOT_FOUND_PAGE } from "../lib/known-routes.ts";
import { isShareable, pageAssetPath, sharedApiKey, staticPageHeaders, staticPageKind } from "../lib/edge-pages.ts";

const isKnownPath = createRouteMatcher(site);
const staticPages = new Set(site.pages);
const NOT_FOUND_HEADERS = { "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate" };

/** ファイルがなければ null */
async function pageAsset(path, kind, env) {
  const asset = await env.ASSETS.fetch(new URL(pageAssetPath(site.buildId, path, kind), "https://assets.local"));
  if (asset.status === 200) return asset.body;
  await asset.body?.cancel();
  return null;
}

/**
 * 使い回すのは Cloudflare の中だけで、ブラウザには保存させない。
 * cache から取り出した返事には、ゾーンの設定（Browser Cache TTL）で max-age=14400 が付くため、必ず付け直す。
 */
function forBrowser(res, source) {
  const headers = new Headers(res.headers);
  headers.set("cache-control", "no-store");
  headers.set("x-api-source", source);
  return new Response(res.body, { status: res.status, headers });
}

async function sharedApi(key, request, env, ctx) {
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return forBrowser(hit, "shared");
  const res = await openNext.fetch(request, env, ctx);
  if (!isShareable(res)) return res;
  ctx.waitUntil(cache.put(key, res.clone()));
  return forBrowser(res, "fresh");
}

const worker = {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const head = request.method === "HEAD";
    // /_next/image と /cdn-cgi/ は OpenNext が扱う
    const internal = pathname.startsWith("/cdn-cgi/") || (pathname.startsWith("/_next/") && !pathname.startsWith("/_next/static/"));
    if (internal) return openNext.fetch(request, env, ctx);

    if (isKnownPath(pathname)) {
      const kind = staticPages.has(pathname) ? staticPageKind(request) : null;
      if (kind) {
        const body = await pageAsset(pathname, kind, env);
        if (body) return new Response(head ? null : body, { headers: staticPageHeaders(kind) });
      }
      const key = sharedApiKey(request);
      return key ? sharedApi(key, request, env, ctx) : openNext.fetch(request, env, ctx);
    }

    if (pathname.startsWith("/api/") || pathname.startsWith("/_next/")) {
      return new Response("Not Found", { status: 404, headers: { ...NOT_FOUND_HEADERS, "content-type": "text/plain; charset=utf-8" } });
    }
    const body = await pageAsset(NOT_FOUND_PAGE[/^\/en(\/|$)/.test(pathname) ? "en" : "ja"], "html", env);
    if (!body) return openNext.fetch(request, env, ctx);
    return new Response(head ? null : body, { status: 404, headers: { ...NOT_FOUND_HEADERS, "content-type": "text/html; charset=utf-8" } });
  },
};

export default worker;

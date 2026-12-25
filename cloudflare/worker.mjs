// Cloudflare Workers の入口。サイトにない URL は、作り置きの 404 ページを Next.js を動かさずに返す。
// 無料プランは CPU 時間が 10ms までで、URL ごとに 404 ページを組み立てると超えるため（docs/cloudflare.md）。
import openNext from "../.open-next/worker.js";
import knownRoutes from "../.open-next/known-routes.json";
import { createRouteMatcher, NOT_FOUND_PAGE } from "../lib/known-routes.ts";

const isKnownPath = createRouteMatcher(knownRoutes);
const HEADERS = { "cache-control": "private, no-cache, no-store, max-age=0, must-revalidate" };

/** 言語ごとの 404 ページ。Worker が起動している間は使い回す */
const pages = {};

async function notFoundHtml(lang, url, env, ctx) {
  if (!pages[lang]) {
    const res = await openNext.fetch(new Request(new URL(NOT_FOUND_PAGE[lang], url)), env, ctx);
    if (res.status !== 200) return null;
    pages[lang] = await res.text();
  }
  return pages[lang];
}

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    // /_next/image と /cdn-cgi/ は OpenNext が扱う
    const internal = pathname.startsWith("/cdn-cgi/") || (pathname.startsWith("/_next/") && !pathname.startsWith("/_next/static/"));
    if (internal || isKnownPath(pathname)) return openNext.fetch(request, env, ctx);

    if (pathname.startsWith("/api/") || pathname.startsWith("/_next/")) {
      return new Response("Not Found", { status: 404, headers: { ...HEADERS, "content-type": "text/plain; charset=utf-8" } });
    }
    const html = await notFoundHtml(/^\/en(\/|$)/.test(pathname) ? "en" : "ja", url, env, ctx);
    if (html === null) return openNext.fetch(request, env, ctx);
    return new Response(html, { status: 404, headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
  },
};

export default worker;

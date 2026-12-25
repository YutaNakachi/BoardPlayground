// Cloudflare Workers の入口。無料プランは CPU 時間が 10ms までなので、次のものは Next.js を動かさずに返す（docs/cloudflare.md）。
// - ビルド時に作ったページ: 静的アセットのファイルをそのまま返す
//   招待リンク・観戦リンクだけは、送ったときに出る見出しを差し替える
// - サイトにない URL: 作り置きの 404 ページ
// - プレイ数・ランキング・稼働状況: 返事を1分だけ使い回す
// 定期実行で、遊ばれた数のバックアップ（毎日）とサイトの確認（30分ごと）もする。
import openNext from "../.open-next/worker.js";
import site from "../.open-next/known-routes.json";
import { createRouteMatcher, NOT_FOUND_PAGE } from "../lib/known-routes.ts";
import { invitePreview } from "../lib/invite-preview.ts";
import { isShareable, pageAssetPath, sharedApiKey, staticPageHeaders, staticPageKind } from "../lib/edge-pages.ts";
import { checkAndAlert } from "../lib/site-alert.ts";
import { backupStatus, runBackup } from "../lib/stats/backup.ts";

const BACKUP_CRON = "20 18-20 * * *";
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

/** 招待リンクを送ったときの見出しと説明を差し替える。ページの中身は変えない */
function withInvitePreview(res, preview) {
  const set = (content) => ({ element: (el) => void el.setAttribute("content", content) });
  return new HTMLRewriter()
    .on('meta[property="og:title"], meta[name="twitter:title"]', set(preview.title))
    .on('meta[property="og:description"], meta[name="twitter:description"]', set(preview.description))
    .on('meta[property="og:url"]', set(preview.url))
    .transform(res);
}

const worker = {
  async scheduled(event, env) {
    if (event.cron !== BACKUP_CRON) {
      const mail = { apiKey: env.RESEND_API_KEY, from: env.RESEND_FROM_EMAIL, to: env.CONTACT_TO_EMAIL };
      console.log(`site check: ${await checkAndAlert(env.STATS_BACKUP, mail)}`);
      return;
    }
    const result = await runBackup(env.STATS_BACKUP, { url: env.NEXT_PUBLIC_SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY });
    console.log(`stats backup: ${result}`);
  },

  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const head = request.method === "HEAD";
    // /_next/image と /cdn-cgi/ は OpenNext が扱う
    const internal = pathname.startsWith("/cdn-cgi/") || (pathname.startsWith("/_next/") && !pathname.startsWith("/_next/static/"));
    if (internal) return openNext.fetch(request, env, ctx);

    // 毎日の保存が続いているかを外から確かめる（scripts/site-check.mjs）
    if (pathname === "/api/backup-status") {
      return Response.json(await backupStatus(env.STATS_BACKUP), { headers: { "cache-control": "no-store" } });
    }

    if (isKnownPath(pathname)) {
      const kind = staticPages.has(pathname) ? staticPageKind(request) : null;
      if (kind) {
        const body = await pageAsset(pathname, kind, env);
        if (body) {
          const res = new Response(head ? null : body, { headers: staticPageHeaders(kind) });
          const preview = kind === "html" && !head ? invitePreview(request.url, site.inviteTitles) : null;
          return preview ? withInvitePreview(res, preview) : res;
        }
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

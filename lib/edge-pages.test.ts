import assert from "node:assert/strict";
import { canServeStatically, isShareable, pageAssetPath, sharedApiKey, staticPageHeaders, staticPageKind } from "@/lib/edge-pages";

const req = (path: string, init?: RequestInit) => new Request(`https://example.com${path}`, init);

assert.equal(staticPageKind(req("/")), "html");
assert.equal(staticPageHeaders("html")["cache-control"], "no-store");
assert.equal(staticPageHeaders("rsc")["cache-control"], "no-store");
assert.equal(staticPageKind(req("/", { method: "HEAD" })), "html");
assert.equal(staticPageKind(req("/", { headers: { RSC: "1" } })), "rsc");
assert.equal(staticPageKind(req("/", { method: "POST" })), null);
assert.equal(staticPageKind(req("/", { headers: { "Next-Action": "x" } })), null);
assert.equal(staticPageKind(req("/", { headers: { RSC: "1", "Next-Router-Segment-Prefetch": "/_tree" } })), null);

assert.equal(canServeStatically({ headers: { "x-nextjs-stale-time": "300", "x-next-cache-tags": "a" } }), true);
assert.equal(canServeStatically({ status: 404 }), false);
assert.equal(canServeStatically({ headers: { "set-cookie": "a=b" } }), false);

assert.equal(pageAssetPath("B", "/", "html"), "/cdn-cgi/_pages/B/html/index.page");
assert.equal(pageAssetPath("B", "/en/play/hex", "rsc"), "/cdn-cgi/_pages/B/rsc/en/play/hex.page");

assert.equal(sharedApiKey(req("/api/stats/games?x=1")), "https://example.com/api/stats/games");
assert.equal(sharedApiKey(req("/api/stats/ranking?period=day&x=1")), "https://example.com/api/stats/ranking?period=day");
assert.equal(sharedApiKey(req("/api/stats/ranking?period=bad")), null);
assert.equal(sharedApiKey(req("/api/stats/play", { method: "POST" })), null);
// オンライン対戦の通信は絶対に使い回さない
for (const path of ["/api/rooms/abc", "/api/rooms/watch?code=ABCDEF"]) assert.equal(sharedApiKey(req(path)), null);

const res = (status: number, cacheControl: string) => new Response(null, { status, headers: { "Cache-Control": cacheControl } });
assert.equal(isShareable(res(200, "public, s-maxage=60")), true);
assert.equal(isShareable(res(200, "no-store")), false);
assert.equal(isShareable(res(503, "public, s-maxage=60")), false);

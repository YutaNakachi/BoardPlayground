import assert from "node:assert/strict";
import { buildKnownRoutes, createRouteMatcher } from "@/lib/known-routes";

const known = buildKnownRoutes({
  appPathRoutes: {
    "/(ja)/page": "/",
    "/(ja)/news/page": "/news",
    "/(ja)/page-not-found/page": "/page-not-found",
    "/(ja)/games/[slug]/page": "/games/[slug]",
    "/api/status/route": "/api/status",
    "/api/rooms/[id]/move/route": "/api/rooms/[id]/move",
  },
  routes: {
    dynamicRoutes: [
      { page: "/api/rooms/[id]/move", regex: "^/api/rooms/([^/]+?)/move(?:/)?$" },
      { page: "/games/[slug]", regex: "^/games/([^/]+?)(?:/)?$" },
      { page: "/live/[id]", regex: "^/live/([^/]+?)(?:/)?$" },
      { page: "/[...missing]", regex: "^/(.+?)(?:/)?$" },
    ],
    redirects: [
      { regex: "^(?:/(.*))/$", internal: true },
      { regex: "^/old(?:/)?$" },
    ],
    rewrites: { beforeFiles: [], afterFiles: [], fallback: [] },
  },
  prerender: {
    routes: { "/": {}, "/news": {}, "/games/gomoku": {}, "/_not-found": {}, "/icon.png": {}, "/page-not-found": {} },
    dynamicRoutes: { "/games/[slug]": {} },
  },
});
const isKnown = createRouteMatcher(known);

for (const path of ["/", "/news", "/news/", "/games/gomoku", "/%67ames/gomoku", "/icon.png", "/api/status", "/api/rooms/abc/move", "/live/1", "/old"]) {
  assert.equal(isKnown(path), true, path);
}
for (const path of ["/no-such", "/games", "/games/no-such", "/api/no-such", "/api/rooms/abc", "/.env", "/a/b/c", "/_not-found", "/page-not-found", "/%E0%A4%A"]) {
  assert.equal(isKnown(path), false, path);
}

/**
 * Cloudflare の入口（cloudflare/worker.mjs）で、サイトにない URL を見分けるための一覧。
 * ビルドのたびに Next.js の出力から作る（scripts/cf-known-routes.ts）。
 */
export type KnownRoutes = {
  /** そのまま一致するパス */
  paths: string[];
  /** 開くたびに作るページ・API の正規表現 */
  patterns: string[];
};

export type RouteManifests = {
  /** app-path-routes-manifest.json */
  appPathRoutes: Record<string, string>;
  /** routes-manifest.json */
  routes: {
    dynamicRoutes: { page: string; regex: string }[];
    redirects: { regex: string; internal?: boolean }[];
    rewrites: { regex: string }[] | Record<string, { regex: string }[]>;
  };
  /** prerender-manifest.json */
  prerender: { routes: Record<string, unknown>; dynamicRoutes: Record<string, unknown> };
};

export const NOT_FOUND_PAGE = { ja: "/page-not-found", en: "/en/page-not-found" } as const;

const isCatchAll = (page: string) => page.includes("[...missing]");

export function buildKnownRoutes({ appPathRoutes, routes, prerender }: RouteManifests): KnownRoutes {
  const hidden = new Set<string>(["/_not-found", ...Object.values(NOT_FOUND_PAGE)]);
  const staticPaths = Object.values(appPathRoutes).filter((page) => !page.includes("["));
  const paths = [...new Set([...staticPaths, ...Object.keys(prerender.routes)])]
    .filter((path) => !hidden.has(path))
    .sort();
  const rewrites = Array.isArray(routes.rewrites) ? routes.rewrites : Object.values(routes.rewrites).flat();
  const patterns = [
    // ビルド時に全ページを作るもの（/games/[slug] など）は paths に載っているので、ここには入れない
    ...routes.dynamicRoutes.filter(({ page }) => !isCatchAll(page) && !(page in prerender.dynamicRoutes)),
    ...routes.redirects.filter(({ internal }) => !internal),
    ...rewrites,
  ].map(({ regex }) => regex);
  return { paths, patterns };
}

export function createRouteMatcher({ paths, patterns }: KnownRoutes): (pathname: string) => boolean {
  const known = new Set(paths);
  const regexps = patterns.map((pattern) => new RegExp(pattern));
  return (pathname) => {
    // 末尾の / は Next.js が付いていない URL へ転送する
    let path = pathname.replace(/\/+$/, "") || "/";
    try {
      path = decodeURIComponent(path);
    } catch {
      return false;
    }
    return known.has(path) || regexps.some((regexp) => regexp.test(path));
  };
}

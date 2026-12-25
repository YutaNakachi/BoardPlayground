// OpenNext の組み立て後に、npm run cf:build の中で動く。
// - サイトにある URL の一覧を .open-next/known-routes.json へ書き出す
// - ビルド時に作ったページを、入口（cloudflare/worker.mjs）がそのまま返せる形で静的アセットへ置く
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { buildKnownRoutes, NOT_FOUND_PAGE } from "../lib/known-routes";
import { canServeStatically, nextPageFile, pageAssetPath } from "../lib/edge-pages";

const read = (name: string) => JSON.parse(readFileSync(`.next/${name}`, "utf8"));
const prerender = read("prerender-manifest.json");
for (const page of Object.values(NOT_FOUND_PAGE)) {
  if (!(page in prerender.routes)) throw new Error(`${page} がビルド時に作られていません`);
}
const known = buildKnownRoutes({
  appPathRoutes: read("app-path-routes-manifest.json"),
  routes: read("routes-manifest.json"),
  prerender,
});
if (!known.paths.includes("/")) throw new Error("トップページが一覧にありません");

const buildId = readFileSync(".next/BUILD_ID", "utf8").trim();
const pages = Object.keys(prerender.routes).filter((path) => {
  const file = `.next/server/app${nextPageFile(path)}`;
  if (!["html", "rsc", "meta"].every((ext) => existsSync(`${file}.${ext}`))) return false;
  if (!canServeStatically(JSON.parse(readFileSync(`${file}.meta`, "utf8")))) return false;
  for (const kind of ["html", "rsc"] as const) {
    const dest = `.open-next/assets${pageAssetPath(buildId, path, kind)}`;
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(`${file}.${kind}`, dest);
  }
  return true;
});
for (const page of ["/", ...Object.values(NOT_FOUND_PAGE)]) {
  if (!pages.includes(page)) throw new Error(`${page} を静的アセットへ置けませんでした`);
}
writeFileSync(".open-next/known-routes.json", JSON.stringify({ ...known, buildId, pages }));
console.log(`known-routes: ${known.paths.length} paths, ${known.patterns.length} patterns, ${pages.length} static pages`);

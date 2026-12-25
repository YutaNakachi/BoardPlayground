// OpenNext の組み立て後に、サイトにある URL の一覧を .open-next/known-routes.json へ書き出す（npm run cf:build の中で動く）。
import { readFileSync, writeFileSync } from "node:fs";
import { buildKnownRoutes, NOT_FOUND_PAGE } from "../lib/known-routes";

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
writeFileSync(".open-next/known-routes.json", JSON.stringify(known));
console.log(`known-routes: ${known.paths.length} paths, ${known.patterns.length} patterns`);

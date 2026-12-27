// OpenNext の組み立て後に、npm run cf:build の中で動く。
// - サイトにある URL の一覧を .open-next/known-routes.json へ書き出す
// - ビルド時に作ったページを、入口（cloudflare/worker.mjs）がそのまま返せる形で静的アセットへ置く
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { buildKnownRoutes, NOT_FOUND_PAGE } from "../lib/known-routes";
import { getAllRegisteredGames } from "../lib/games";
import { gameCopy } from "../lib/i18n/en";
import { isOnlineGame } from "../lib/online/types";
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
// Next の JS 自体が届かない場合にも動くよう、最初の外部ファイルより前に置く。
const recovery = readFileSync("cloudflare/asset-recovery.js", "utf8");
const pages = Object.keys(prerender.routes).filter((path) => {
  const file = `.next/server/app${nextPageFile(path)}`;
  if (!["html", "rsc", "meta"].every((ext) => existsSync(`${file}.${ext}`))) return false;
  if (!canServeStatically(JSON.parse(readFileSync(`${file}.meta`, "utf8")))) return false;
  for (const kind of ["html", "rsc"] as const) {
    const dest = `.open-next/assets${pageAssetPath(buildId, path, kind)}`;
    mkdirSync(dirname(dest), { recursive: true });
    if (kind === "html") {
      const html = readFileSync(`${file}.html`, "utf8");
      const start = /<head>(?:<meta charset="utf-8"\s*\/?>)?/i;
      if (!start.test(html)) throw new Error(`${path} に head がありません`);
      writeFileSync(dest, html.replace(start, (tag) => `${tag}<script>${recovery}</script>`));
    } else {
      copyFileSync(`${file}.rsc`, dest);
    }
  }
  return true;
});
for (const page of ["/", ...Object.values(NOT_FOUND_PAGE)]) {
  if (!pages.includes(page)) throw new Error(`${page} を静的アセットへ置けませんでした`);
}
/** 招待リンクの見出しに使うゲーム名（lib/invite-preview.ts） */
const inviteTitles: Record<string, string> = {};
for (const { slug, title } of getAllRegisteredGames().filter((game) => isOnlineGame(game.slug))) {
  const english = gameCopy[slug]?.[0];
  if (pages.includes(`/play/${slug}`)) inviteTitles[`/play/${slug}`] = title;
  if (english && pages.includes(`/en/play/${slug}`)) inviteTitles[`/en/play/${slug}`] = english;
}
if (!inviteTitles["/play/gomoku"]) throw new Error("招待リンクの見出しに使うゲーム名を作れませんでした");
writeFileSync(".open-next/known-routes.json", JSON.stringify({ ...known, buildId, pages, inviteTitles }));
console.log(`known-routes: ${known.paths.length} paths, ${known.patterns.length} patterns, ${pages.length} static pages`);

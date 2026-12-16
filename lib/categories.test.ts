import {
  getAllCategoryDefs,
  getCategoryByKey,
  getCategoryGames,
  getRelatedGames,
  getVisibleCategories,
} from "./categories";
import { getAllGames, getGameBySlug, getRegisteredGameBySlug } from "./games";
import { mindGamePicks } from "./mind-games";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const defs = getAllCategoryDefs();
const keys = defs.map((category) => category.key);
assert(new Set(keys).size === keys.length, "カテゴリ key が重複している");
for (const key of keys) {
  assert(/^[a-z0-9-]+$/.test(key), `カテゴリ key は小文字英数とハイフンのみ: ${key}`);
}

const visible = getVisibleCategories();
const mindGames = getCategoryGames(getCategoryByKey("mind-game")!);
const picks = mindGamePicks(mindGames);
assert(picks.length === 7 && picks.some(p => p.slug === "coin-smuggling"), "心理戦特集の7本を掲載ゲームから取得できる");
assert(new Set(picks.map(pick => pick.slug)).size === picks.length, "特集のゲームに重複がない");
assert(mindGamePicks(mindGames.map(game => ({ ...game, listed: false }))).length === 0,
  "非掲載のゲームを特集に出さない");
for (const category of visible) {
  const games = getCategoryGames(category);
  assert(games.length > 0, `表示カテゴリに掲載ゲームがない: ${category.key}`);
  assert(games.every((game) => game.listed), `未掲載ゲームが含まれる: ${category.key}`);
}

const solo = getCategoryByKey("solo");
assert(solo != null, "solo カテゴリがある");
assert(
  getCategoryGames(solo!).every((game) => game.playersMax === 1),
  "solo は1人用だけ"
);

const online = getCategoryByKey("online");
assert(online != null, "online カテゴリがある");
assert(
  getCategoryGames(online!).some((game) => game.slug === "reversi"),
  "online にリバーシが入る"
);

const reversi = getGameBySlug("reversi")!;
const related = getRelatedGames(reversi);
assert(related.length > 0 && related.length <= 4, "似ているゲームは1〜4件");
assert(!related.some((game) => game.slug === "reversi"), "自分自身は含まない");
assert(related.every((game) => game.listed), "似ているゲームは掲載済みのみ");

assert(getAllGames().length > 0, "掲載ゲームがある");
const hidden = getRegisteredGameBySlug("star-trade");
if (hidden && !hidden.listed) {
  assert(
    visible.every((category) => !getCategoryGames(category).includes(hidden)),
    "未掲載ゲームはカテゴリに出ない"
  );
}

console.log("categories tests passed");

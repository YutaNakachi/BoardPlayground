import assert from "node:assert/strict";
import { getAllGames } from "./games";
import { homePaths, localizedAlternates } from "./i18n";
import { gameCopy } from "./i18n/en";

for (const game of getAllGames()) {
  const copy = gameCopy[game.slug];
  assert.ok(copy?.[0].trim() && copy[1].trim(), `Missing English catalog copy for ${game.slug}`);
}

const ja = localizedAlternates("ja", homePaths);
const en = localizedAlternates("en", homePaths);
assert.equal(ja.canonical, "/");
assert.equal(en.canonical, "/en");
assert.deepEqual(ja.languages, { ja: "/", en: "/en", "x-default": "/" });
assert.deepEqual(en.languages, ja.languages);

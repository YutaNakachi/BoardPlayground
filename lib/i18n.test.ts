import assert from "node:assert/strict";
import { getAllGames } from "./games";
import { englishGames, gamePaths, homePaths, localizedAlternates, translatedPaths } from "./i18n";
import { loadGameRules } from "./game-rules";
import { buildPageMetadata } from "./seo";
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

for (const slug of englishGames) {
  const game = getAllGames().find(g => g.slug === slug);
  assert.ok(game, `Unlisted English game: ${slug}`);
  const rules = loadGameRules(slug, undefined, "en");
  assert.ok(rules && rules.sections.length > 0, `No English rules: ${slug}`);
  assert.equal(rules.title, gameCopy[slug]?.[0]);
  assert.equal(loadGameRules(slug)?.title, game.title);
  for (const section of ["games", "play"] as const) {
    const paths = gamePaths(section, slug);
    assert.deepEqual(translatedPaths(paths.ja), paths);
    const meta = buildPageMetadata({ title: game.title, description: game.description, path: paths.ja });
    assert.deepEqual(meta.alternates, localizedAlternates("ja", paths));
    assert.deepEqual(meta.alternates?.languages, localizedAlternates("en", paths).languages);
  }
}

assert.deepEqual(translatedPaths("/category/mind-game"), { ja: "/category/mind-game", en: "/en/category/mind-game" });
assert.deepEqual(
  buildPageMetadata({ title: "t", description: "d", path: "/category/mind-game" }).alternates?.languages,
  { ja: "/category/mind-game", en: "/en/category/mind-game", "x-default": "/category/mind-game" }
);
assert.equal(translatedPaths("/category/board"), undefined);
assert.equal(translatedPaths("/play/nonexistent"), undefined);
assert.equal(translatedPaths("/games/hex/extra"), undefined);

import assert from "node:assert/strict";
import { articleGameSlugs, getAllArticles, getStrategyArticleForGame } from "./articles";
import { getGameBySlug } from "./games";

const articles = getAllArticles();
assert.equal(new Set(articles.map((a) => a.slug)).size, articles.length);

for (const article of articles) {
  // 紹介するゲームはすべて掲載中
  for (const slug of articleGameSlugs(article)) {
    const game = getGameBySlug(slug);
    assert.ok(game?.listed, `${article.slug}: ${slug} is not listed`);
  }
  if (article.gameSlug) assert.ok(getGameBySlug(article.gameSlug)?.listed);
  for (const section of article.sections) {
    for (const block of section.blocks) {
      if (block.type === "board") {
        const size = block.size ?? 3;
        assert.match(block.cells, /^[xo.*]+$/);
        assert.equal(block.cells.length, size * (block.rows ?? size), `${article.slug}: board size`);
      }
      if (block.type === "table") for (const row of block.rows) assert.equal(row.length, block.head.length);
    }
  }
}

assert.equal(getStrategyArticleForGame("nim")?.slug, "nim-strategy");
assert.equal(getStrategyArticleForGame("gomoku")?.slug, "gomoku-strategy");
assert.equal(getStrategyArticleForGame("reversi")?.slug, "reversi-strategy");
assert.equal(getStrategyArticleForGame("checkers")?.slug, "checkers-strategy");
assert.equal(getStrategyArticleForGame("gravity-four")?.slug, "gravity-four-strategy");
assert.equal(getStrategyArticleForGame("hex"), undefined);

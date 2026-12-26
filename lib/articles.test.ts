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
  for (const pick of article.quickPlay ?? []) assert.ok(getGameBySlug(pick.slug)?.listed, `${article.slug}: quickPlay ${pick.slug} is not listed`);
  for (const section of article.sections) {
    for (const block of section.blocks) {
      if (block.type === "cards") {
        assert.ok(block.caption.trim());
        assert.ok(block.columns.length > 0 && block.columns.length <= 7);
        const faces = new Set<string>();
        for (const column of block.columns) {
          let faceUp = false;
          for (const card of column) {
            if (card === "?") {
              assert.ok(!faceUp);
              continue;
            }
            faceUp = true;
            const key = card.join("-");
            assert.match(key, /^(A|[2-9]|10|J|Q|K)-(spade|heart|diamond|club)$/);
            assert.ok(!faces.has(key));
            faces.add(key);
          }
          assert.ok(!column.length || faceUp);
        }
        assert.ok(faces.size > 0);
      }
      if (block.type === "board") {
        const size = block.size ?? 3;
        if (block.look === "mancala") {
          const counts = [...block.cells, ...block.goals];
          assert.ok(counts.every((n) => Number.isInteger(n) && n >= 0));
          assert.equal(counts.reduce((sum, n) => sum + n, 0), 48);
        } else {
          assert.match(block.cells, /^[xo.*]+$/);
        }
        assert.equal(block.cells.length, size * (block.rows ?? size), `${article.slug}: board size`);
      }
      if (block.type === "play") assert.ok(getGameBySlug(block.slug)?.listed, `${article.slug}: play ${block.slug} is not listed`);
      if (block.type === "table") for (const row of block.rows) assert.equal(row.length, block.head.length);
    }
  }
}

assert.equal(getStrategyArticleForGame("nim")?.slug, "nim-strategy");
assert.equal(getStrategyArticleForGame("gomoku")?.slug, "gomoku-strategy");
assert.equal(getStrategyArticleForGame("reversi")?.slug, "reversi-strategy");
assert.equal(getStrategyArticleForGame("checkers")?.slug, "checkers-strategy");
assert.equal(getStrategyArticleForGame("gravity-four")?.slug, "gravity-four-strategy");
assert.equal(getStrategyArticleForGame("mancala")?.slug, "mancala-strategy");
assert.equal(getStrategyArticleForGame("hex")?.slug, "hex-strategy");
assert.equal(getStrategyArticleForGame("klondike")?.slug, "klondike-strategy");
assert.equal(getStrategyArticleForGame("hasami-shogi")?.slug, "hasami-shogi-strategy");
assert.equal(getStrategyArticleForGame("fox-hounds")?.slug, "fox-hounds-strategy");

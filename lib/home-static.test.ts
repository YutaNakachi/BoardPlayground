import assert from "node:assert/strict";
import { getAllGames } from "@/lib/games";
import { getHomeRecommendations } from "@/lib/home-recommendation";
import { getPublishedAnnouncements, jstDateToDate } from "@/lib/site-announcements";
import { rankingFromCounts } from "@/lib/stats/ranking-data";

// おすすめは渡した日付だけで決まり、翌日は別の組み合わせになる
const games = getAllGames();
const slugs = (day: string) => getHomeRecommendations(games, day).map((r) => r.game.slug).join();
assert.equal(slugs("2026-12-25"), slugs("2026-12-25"));
assert.notEqual(slugs("2026-12-25"), slugs("2026-12-26"));

// 掲載開始日は日本時間の当日から載る
const newest = getPublishedAnnouncements(jstDateToDate("2999-01-01"))[0];
assert.ok(newest.startsAt);
const has = (day: string) => getPublishedAnnouncements(jstDateToDate(day)).some((i) => i.id === newest.id);
assert.equal(has(newest.startsAt), true);
assert.equal(has("2000-01-01"), false);

// ビルド時のランキングは掲載中のゲームだけを多い順に並べる
const [a, b] = games;
const ranking = rankingFromCounts({ [a.slug]: 3, [b.slug]: 9, "not-listed-game": 99 });
assert.deepEqual(ranking.map((r) => [r.rank, r.slug, r.playCount]), [[1, b.slug, 9], [2, a.slug, 3]]);
assert.deepEqual(rankingFromCounts({}), []);

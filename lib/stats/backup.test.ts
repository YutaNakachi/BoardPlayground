import assert from "node:assert/strict";
import { BACKUP_TABLES, backupStatus, readTable, rowsToRestore, runBackup, type BackupRow, type BackupStore } from "./backup";

const [total, daily] = BACKUP_TABLES;

function memoryStore() {
  const data = new Map<string, string>();
  const ttl = new Map<string, number | undefined>();
  const store: BackupStore = {
    get: async (key) => data.get(key) ?? null,
    put: async (key, value, options) => {
      data.set(key, value);
      ttl.set(key, options?.expirationTtl);
    },
  };
  return { store, data, ttl };
}

/** Supabase と同じく、1回に最大1000行と全体の行数を返す */
function database(tables: Record<string, BackupRow[]>, claimedTotal?: number) {
  let calls = 0;
  const fetcher = (async (input: string) => {
    calls++;
    const url = new URL(input);
    const rows = tables[url.pathname.split("/").pop()!];
    if (!rows) return new Response("{}", { status: 500 });
    const offset = Number(url.searchParams.get("offset"));
    const page = rows.slice(offset, offset + 1000);
    const range = page.length ? `${offset}-${offset + page.length - 1}` : "*";
    return Response.json(page, { headers: { "content-range": `${range}/${claimedTotal ?? rows.length}` } });
  }) as typeof fetch;
  return { db: { url: "https://db.test", key: "k", fetch: fetcher }, calls: () => calls };
}

const row = (i: number) => ({ game_slug: `g${i}`, play_date: "2026-12-25", play_count: i + 1 });
const full = {
  game_stats_total: [{ game_slug: "gomoku", play_count: 5 }],
  game_stats_daily: Array.from({ length: 2300 }, (_, i) => row(i)),
  game_rule_play_clicks_daily: [],
};

async function main() {
  // 1000行を超えても、ちょうど1000行でも、全部読む
  assert.deepEqual(await readTable(database(full).db, daily), full.game_stats_daily);
  const exact = database({ game_stats_daily: full.game_stats_daily.slice(0, 1000) });
  assert.equal((await readTable(exact.db, daily)).length, 1000);
  assert.equal(exact.calls(), 1);
  // 途中で切れたら失敗にする
  await assert.rejects(readTable(database({ game_stats_daily: [row(0)] }, 2).db, daily), /行数/);

  const now = new Date("2026-12-31T18:20:00Z"); // 日本時間では 2027-01-01 3:20
  const saved = memoryStore();
  assert.deepEqual(await backupStatus(saved.store, now), { ok: false, createdAt: null });
  assert.equal(await runBackup(saved.store, database(full).db, now), "saved");
  assert.deepEqual([...saved.data.keys()].sort(), ["daily/2027-01-01", "latest", "monthly/2027-01"]);
  assert.equal(saved.ttl.get("daily/2027-01-01"), 90 * 86400);
  assert.equal(saved.ttl.get("monthly/2027-01"), undefined);
  assert.deepEqual(JSON.parse(saved.data.get("daily/2027-01-01")!).tables, full);

  // 同じ日の2回目は読みに行かない。翌日は保存する
  const again = database(full);
  assert.equal(await runBackup(saved.store, again.db, new Date("2026-12-31T19:20:00Z")), "skipped");
  assert.equal(again.calls(), 0);
  assert.equal(await runBackup(saved.store, database(full).db, new Date("2027-01-01T18:20:00Z")), "saved");

  // 1回抜けたら知らせる
  assert.equal((await backupStatus(saved.store, new Date("2027-01-02T19:00:00Z"))).ok, true);
  assert.equal((await backupStatus(saved.store, new Date("2027-01-03T07:00:00Z"))).ok, false);

  // 読めない・空のときは何も書かない
  for (const broken of [{ ...full, game_stats_total: [] }, { game_stats_total: full.game_stats_total }]) {
    const untouched = memoryStore();
    await assert.rejects(runBackup(untouched.store, database(broken).db, now));
    assert.equal(untouched.data.size, 0);
  }

  // 戻すのは、消えた行と減った行だけ
  const count = (game_slug: string, play_count: number) => ({ game_slug, play_count });
  assert.deepEqual(
    rowsToRestore(total, [count("a", 5), count("b", 5), count("c", 5), count("d", 5)], [count("a", 5), count("b", 9), count("c", 2)]),
    [count("c", 5), count("d", 5)],
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

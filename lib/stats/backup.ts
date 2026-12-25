/**
 * 遊ばれた数のバックアップ。Cloudflare の入口（cloudflare/worker.mjs）の定期実行で、非公開の KV に毎日1回保存する。
 * 部屋の情報は短時間で消える一時的なもので、名前も入るため対象にしない。
 * 使い方と戻し方は docs/cloudflare.md。
 */
export const BACKUP_TABLES = [
  { name: "game_stats_total", keys: ["game_slug"], count: "play_count" },
  { name: "game_stats_daily", keys: ["play_date", "game_slug"], count: "play_count" },
  { name: "game_rule_play_clicks_daily", keys: ["click_date", "game_slug"], count: "click_count" },
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];
export type BackupRow = Record<string, string | number>;
export type Backup = { version: 1; createdAt: string; tables: Record<string, BackupRow[]> };
export type LatestBackup = { date: string; createdAt: string; rows: Record<string, number> };

export type BackupStore = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};
type Database = { url: string; key: string; fetch?: typeof fetch };

const PAGE_SIZE = 1000; // Supabase が1回に返す行数の上限
const DAILY_TTL = 90 * 24 * 60 * 60;
const LATEST_KEY = "latest";
/** 毎日の保存が1回抜けた時点で気づけるようにする */
const STALE_AFTER_MS = 36 * 60 * 60 * 1000;

export async function readTable(db: Database, table: BackupTable): Promise<BackupRow[]> {
  const rows: BackupRow[] = [];
  for (;;) {
    const query = `select=*&order=${table.keys.join(",")}&limit=${PAGE_SIZE}&offset=${rows.length}`;
    const res = await (db.fetch ?? fetch)(`${db.url}/rest/v1/${table.name}?${query}`, {
      headers: { apikey: db.key, authorization: `Bearer ${db.key}`, prefer: "count=exact" },
    });
    if (!res.ok) throw new Error(`${table.name}: 読み取り失敗 (${res.status})`);
    const total = Number(res.headers.get("content-range")?.split("/")[1] || NaN);
    const page = (await res.json()) as BackupRow[];
    rows.push(...page);
    if (rows.length === total) return rows;
    // 途中までの内容を、そろったものとして保存しない
    if (!Number.isInteger(total) || page.length === 0 || rows.length > total) {
      throw new Error(`${table.name}: 行数が合いません (${rows.length}/${total})`);
    }
  }
}

const jstDate = (now: Date) => new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** 今日の分があれば何もしない（失敗に備えて1日に数回動かすため） */
export async function runBackup(store: BackupStore, db: Database, now = new Date()): Promise<"saved" | "skipped"> {
  const date = jstDate(now);
  if ((await readLatest(store))?.date === date) return "skipped";

  const tables: Backup["tables"] = {};
  for (const table of BACKUP_TABLES) tables[table.name] = await readTable(db, table);
  if (tables.game_stats_total.length === 0) throw new Error("game_stats_total が空なので保存しません");

  const createdAt = now.toISOString();
  const body = JSON.stringify({ version: 1, createdAt, tables } satisfies Backup);
  await store.put(`daily/${date}`, body, { expirationTtl: DAILY_TTL });
  await store.put(`monthly/${date.slice(0, 7)}`, body); // その月の最後の分が残る
  const rows = Object.fromEntries(Object.entries(tables).map(([name, list]) => [name, list.length]));
  await store.put(LATEST_KEY, JSON.stringify({ date, createdAt, rows } satisfies LatestBackup));
  return "saved";
}

async function readLatest(store: BackupStore): Promise<LatestBackup | null> {
  const text = await store.get(LATEST_KEY);
  return text ? (JSON.parse(text) as LatestBackup) : null;
}

/** 外から見える確認用。中身は出さず、最後に保存できた日時だけを返す */
export async function backupStatus(store: BackupStore, now = new Date()): Promise<{ ok: boolean; createdAt: string | null }> {
  const createdAt = (await readLatest(store))?.createdAt ?? null;
  return { ok: createdAt !== null && now.getTime() - Date.parse(createdAt) < STALE_AFTER_MS, createdAt };
}

/** 戻す行。消えた行と、バックアップより数が減った行だけ。その後に増えた数は減らさない */
export function rowsToRestore(table: BackupTable, saved: BackupRow[], current: BackupRow[]): BackupRow[] {
  const id = (row: BackupRow) => table.keys.map((key) => row[key]).join("|");
  const counts = new Map(current.map((row) => [id(row), Number(row[table.count])]));
  return saved.filter((row) => Number(row[table.count]) > (counts.get(id(row)) ?? 0));
}

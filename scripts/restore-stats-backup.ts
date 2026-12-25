// 遊ばれた数をバックアップから戻す。使い方は docs/cloudflare.md の「バックアップ」。
//   npx tsx --env-file=.env.local scripts/restore-stats-backup.ts <ファイル>          … 何が戻るかを見るだけ
//   npx tsx --env-file=.env.local scripts/restore-stats-backup.ts <ファイル> --apply  … 実際に戻す
import { readFileSync } from "node:fs";
import { BACKUP_TABLES, readTable, rowsToRestore, type Backup } from "../lib/stats/backup";

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const file = args.find((arg) => !arg.startsWith("--"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!file || !url || !key) throw new Error("バックアップのファイルと、Supabase の環境変数が必要です");

  const backup = JSON.parse(readFileSync(file, "utf8")) as Backup;
  if (backup.version !== 1 || BACKUP_TABLES.some(({ name }) => !Array.isArray(backup.tables?.[name]))) {
    throw new Error("バックアップの形が違います");
  }
  console.log(`バックアップの日時: ${backup.createdAt}`);
  for (const table of BACKUP_TABLES) {
    const saved = backup.tables[table.name];
    const rows = rowsToRestore(table, saved, await readTable({ url, key }, table));
    console.log(`${table.name}: ${saved.length} 行のうち ${rows.length} 行を戻す`);
    for (const row of rows.slice(0, 5)) console.log("  ", JSON.stringify(row));
    if (!apply || rows.length === 0) continue;
    const res = await fetch(`${url}/rest/v1/${table.name}?on_conflict=${table.keys.join(",")}`, {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(`${table.name}: 書き込み失敗 (${res.status}) ${await res.text()}`);
  }
  console.log(apply ? "戻しました" : "確認だけです。戻すときは --apply を付けてください");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

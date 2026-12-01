#!/usr/bin/env node
// lib/ 配下の *.test.ts を tsx で順に実行する（各ファイルは assert 失敗で throw する単体スクリプト）。
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const filter = process.argv[2];

function collect(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...collect(p));
    else if (name.endsWith(".test.ts")) out.push(p);
  }
  return out;
}

const files = collect(join(root, "lib"))
  .map((f) => relative(root, f).replace(/\\/g, "/"))
  .filter((f) => !filter || f.includes(filter))
  .sort();

let failed = 0;
for (const file of files) {
  const r = spawnSync("npx", ["--no-install", "tsx", file], { stdio: "pipe", shell: true, encoding: "utf8" });
  if (r.status === 0) {
    console.log(`✓ ${file}`);
  } else {
    failed++;
    console.log(`✗ ${file}`);
    process.stdout.write(r.stdout ?? "");
    process.stderr.write(r.stderr ?? "");
  }
}

console.log(`\n${files.length - failed}/${files.length} passed`);
process.exit(failed ? 1 : 0);

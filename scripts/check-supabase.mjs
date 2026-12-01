#!/usr/bin/env node

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvLocal() {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq);
    const value = trimmed.slice(eq + 1);
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const checks = [
  { table: "game_stats_total", label: "stats" },
  { table: "rooms", label: "rooms" },
];

let failed = false;

for (const { table, label } of checks) {
  const { error } = await db.from(table).select("*").limit(1);
  if (error) {
    console.error(`[fail] ${label}: ${error.message}`);
    failed = true;
  } else {
    console.log(`[ok] ${label}`);
  }
}

const { error: optionsError } = await db.from("rooms").select("game_options").limit(1);
if (optionsError) {
  console.warn(`[warn] game_options column: ${optionsError.message}`);
  console.warn("       Run: npm run db:migrate");
} else {
  console.log("[ok] game_options column");
}

if (anonKey) {
  const anon = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Realtime postgres_changes 用に room_state だけは anon で読める必要がある
  const { error: anonStateError } = await anon.from("room_state").select("room_id").limit(1);
  if (anonStateError) {
    console.error(`[fail] anon room_state: ${anonStateError.message}`);
    console.error("       Check 007_explicit_grants.sql and Realtime RLS policies");
    failed = true;
  } else {
    console.log("[ok] anon select on room_state");
  }

  // 010_online_hardening.sql 以降、rooms / room_players は API（service_role）経由のみ
  for (const [table, column] of [["rooms", "id"], ["room_players", "room_id"]]) {
    const { data: rows, error: anonError } = await anon.from(table).select(column).limit(1);
    if (
      anonError &&
      (anonError.code === "42501" || /permission denied/i.test(anonError.message))
    ) {
      console.log(`[ok] anon denied on ${table} (expected)`);
    } else if (!anonError && (!rows || rows.length === 0)) {
      console.log(`[ok] anon sees no ${table} rows (RLS)`);
    } else if (!anonError) {
      console.warn(
        `[warn] anon can read ${table} — apply 010_online_hardening.sql (player tokens / RLS)`
      );
    } else {
      console.warn(`[warn] anon ${table}: ${anonError.message}`);
    }
  }

  const { error: anonStatsError } = await anon
    .from("game_stats_total")
    .select("game_slug")
    .limit(1);
  if (
    anonStatsError &&
    (anonStatsError.code === "42501" ||
      /permission denied/i.test(anonStatsError.message))
  ) {
    console.log("[ok] anon denied on game_stats_total (expected)");
  } else if (!anonStatsError) {
    console.warn(
      "[warn] anon can query game_stats_total — legacy auto-grants may still apply; ensure 007_explicit_grants.sql is applied before 2026-10-30",
    );
  } else {
    console.warn(`[warn] anon game_stats_total: ${anonStatsError.message}`);
  }

  const { data: anonSecrets, error: anonSecretsError } = await anon
    .from("room_secrets")
    .select("room_id")
    .limit(1);
  if (
    anonSecretsError &&
    (anonSecretsError.code === "42501" ||
      /permission denied/i.test(anonSecretsError.message))
  ) {
    console.log("[ok] anon denied on room_secrets (expected)");
  } else if (!anonSecretsError && (!anonSecrets || anonSecrets.length === 0)) {
    console.log("[ok] anon sees no room_secrets rows (RLS or no grant)");
  } else if (!anonSecretsError) {
    console.error("[fail] anon can read room_secrets — enable RLS (009) and revoke anon grants");
    failed = true;
  } else {
    console.warn(`[warn] anon room_secrets: ${anonSecretsError.message}`);
  }
} else {
  console.warn("[skip] anon GRANT checks (set NEXT_PUBLIC_SUPABASE_ANON_KEY)");
}

const { error: secretsError } = await db.from("room_secrets").select("room_id").limit(1);
if (secretsError) {
  if (/room_secrets/i.test(secretsError.message) && /does not exist/i.test(secretsError.message)) {
    console.warn("[warn] room_secrets table missing — run npm run db:migrate (008)");
  } else {
    console.error(`[fail] room_secrets (service_role): ${secretsError.message}`);
    failed = true;
  }
} else {
  console.log("[ok] room_secrets (service_role)");
}

process.exit(failed ? 1 : 0);

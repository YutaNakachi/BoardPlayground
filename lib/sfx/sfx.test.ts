import { SFX_IDS, isSfxId, resolveOutcomeSfx } from "./catalog";
import { SFX_ENABLED_KEY, parseSfxEnabled, readSfxEnabled, writeSfxEnabled, type SfxStorage } from "./prefs";
import { SFX_RECIPES } from "./synth";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

// --- カタログ ---
assert(new Set(SFX_IDS).size === SFX_IDS.length, "catalog: ids are unique");
for (const id of SFX_IDS) {
  assert(typeof SFX_RECIPES[id] === "function", `catalog: recipe exists for ${id}`);
}
assert(Object.keys(SFX_RECIPES).length === SFX_IDS.length, "catalog: no extra recipes");
assert(isSfxId("win") && !isSfxId("nope") && !isSfxId(3), "catalog: isSfxId");

// --- 設定の保存 ---
function memoryStorage(): SfxStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

assert(parseSfxEnabled(null) === true, "prefs: default ON");
assert(parseSfxEnabled("0") === false, "prefs: '0' is OFF");
assert(parseSfxEnabled("1") === true, "prefs: '1' is ON");
assert(readSfxEnabled(null) === true, "prefs: no storage → ON");

const mem = memoryStorage();
assert(readSfxEnabled(mem) === true, "prefs: empty storage → ON");
writeSfxEnabled(mem, false);
assert(mem.data.get(SFX_ENABLED_KEY) === "0", "prefs: writes '0'");
assert(readSfxEnabled(mem) === false, "prefs: reads OFF back");
writeSfxEnabled(mem, true);
assert(readSfxEnabled(mem) === true, "prefs: reads ON back");

const throwing: SfxStorage = {
  getItem: () => {
    throw new Error("denied");
  },
  setItem: () => {
    throw new Error("denied");
  },
};
assert(readSfxEnabled(throwing) === true, "prefs: storage error → ON");
writeSfxEnabled(throwing, false); // throw しない

// --- 終局音の視点 ---
assert(resolveOutcomeSfx({ winners: [0], perspectiveSeat: 0 }) === "win", "outcome: my win");
assert(resolveOutcomeSfx({ winners: [1], perspectiveSeat: 0 }) === "lose", "outcome: my loss");
assert(resolveOutcomeSfx({ winners: [0, 1], perspectiveSeat: 0 }) === "draw", "outcome: shared → draw");
assert(resolveOutcomeSfx({ winners: [], draw: true, perspectiveSeat: 1 }) === "draw", "outcome: draw flag");
assert(resolveOutcomeSfx({ winners: [1] }) === "finish", "outcome: local PvP → neutral");
assert(resolveOutcomeSfx({ winners: [1], perspectiveSeat: -1 }) === "finish", "outcome: spectator → neutral");
assert(resolveOutcomeSfx({ winners: [], solo: true }) === "win", "outcome: solo clear");

console.log("sfx.test.ts: ok");

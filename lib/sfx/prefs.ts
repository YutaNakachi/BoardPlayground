/**
 * 効果音 ON/OFF の設定（localStorage に保存。既定は ON）。
 * ストレージは差し替え可能にして、単体テストでも使えるようにしている。
 */
export const SFX_ENABLED_KEY = "bp_sfx_enabled";

export type SfxStorage = Pick<Storage, "getItem" | "setItem">;

export function parseSfxEnabled(raw: string | null | undefined): boolean {
  if (raw === "0" || raw === "false") return false;
  return true;
}

export function readSfxEnabled(storage: SfxStorage | null | undefined): boolean {
  if (!storage) return true;
  try {
    return parseSfxEnabled(storage.getItem(SFX_ENABLED_KEY));
  } catch {
    return true;
  }
}

export function writeSfxEnabled(storage: SfxStorage | null | undefined, enabled: boolean): void {
  if (!storage) return;
  try {
    storage.setItem(SFX_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
    // プライベートモード等で保存できなくても、このタブ内の設定は効かせる
  }
}

function browserStorage(): SfxStorage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

let cached: boolean | null = null;
const listeners = new Set<() => void>();

export function getSfxEnabled(): boolean {
  if (cached === null) cached = readSfxEnabled(browserStorage());
  return cached;
}

/** SSR では ON とみなす（クライアントで localStorage の値に合わせる） */
export function getServerSfxEnabled(): boolean {
  return true;
}

export function setSfxEnabled(enabled: boolean): void {
  cached = enabled;
  writeSfxEnabled(browserStorage(), enabled);
  listeners.forEach((l) => l());
}

export function subscribeSfxEnabled(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SFX_ENABLED_KEY) return;
    cached = parseSfxEnabled(e.newValue);
    listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

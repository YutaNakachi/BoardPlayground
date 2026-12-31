const STORAGE_KEY = "bp_player_id";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidPlayerId(value: string): boolean {
  return UUID_RE.test(value);
}

let temporaryId: string | undefined;

export function getOrCreatePlayerId(): string {
  if (typeof window === "undefined") return "";
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && isValidPlayerId(stored)) return stored;
    const id = temporaryId ?? crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    // 保存を拒否するアプリ内ブラウザでも、ページを閉じるまでは同じIDを使う。
    return temporaryId ??= crypto.randomUUID();
  }
}

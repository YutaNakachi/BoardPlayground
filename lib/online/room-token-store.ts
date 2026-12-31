import { normalizeRoomCodeInput } from "./room-code";

/**
 * 部屋ごとのプレイヤートークンをブラウザに保存する（クライアント用）。
 * localStorage に置くので、同じブラウザの別タブ・再読み込みでも同じ席へ戻れる。
 * トークンは x-player-token ヘッダーでだけ送る（URL やブロードキャストに載せない）。
 */

const STORAGE_KEY = "bp_room_tokens";
/** 部屋 TTL（24 時間・着手で延長）より長めに残す */
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 20;

export type RoomTokenEntry = {
  roomId: string;
  code: string;
  token: string;
  savedAt: number;
};

type StorageLike = Pick<Storage, "getItem" | "setItem">;

// 保存を拒否する環境でも、同じページ内の遷移では席を引き継ぐ。
let temporary: string | null = null;
const browserStore: StorageLike = {
  getItem(key) {
    if (temporary !== null) return temporary;
    return localStorage.getItem(key);
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
      if (localStorage.getItem(key) === value) {
        temporary = null;
        return;
      }
    } catch {
      // 容量超過・ストレージ無効
    }
    temporary = value;
  },
};

export function isTemporarySeat(roomId: string): boolean {
  return temporary !== null && !!readRoomTokenByRoomId(roomId, browserStore);
}

function defaultStorage(): StorageLike | null {
  return typeof window === "undefined" ? null : browserStore;
}

function isEntry(value: unknown): value is RoomTokenEntry {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.roomId === "string" &&
    typeof v.code === "string" &&
    typeof v.token === "string" &&
    typeof v.savedAt === "number"
  );
}

/** 古い・多すぎるエントリを落とす（新しい順に MAX_ENTRIES 件まで） */
export function pruneRoomTokenEntries(
  entries: RoomTokenEntry[],
  now: number
): RoomTokenEntry[] {
  return entries
    .filter((e) => now - e.savedAt <= MAX_AGE_MS)
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, MAX_ENTRIES);
}

function readAll(storage: StorageLike | null): RoomTokenEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isEntry) : [];
  } catch {
    return [];
  }
}

function writeAll(storage: StorageLike | null, entries: RoomTokenEntry[]): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // プライベートモードなど。同じタブではメモリ上のトークンで続行できる
  }
}

export function saveRoomToken(
  entry: { roomId: string; code: string; token: string },
  storage: StorageLike | null = defaultStorage(),
  now = Date.now()
): void {
  const code = normalizeRoomCodeInput(entry.code);
  const rest = readAll(storage).filter(
    (e) => e.roomId !== entry.roomId && normalizeRoomCodeInput(e.code) !== code
  );
  writeAll(
    storage,
    pruneRoomTokenEntries(
      [{ roomId: entry.roomId, code, token: entry.token, savedAt: now }, ...rest],
      now
    )
  );
}

export function readRoomTokenByRoomId(
  roomId: string,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now()
): string | null {
  const hit = pruneRoomTokenEntries(readAll(storage), now).find(
    (e) => e.roomId === roomId
  );
  return hit?.token ?? null;
}

export function removeRoomToken(
  roomId: string,
  token: string,
  storage: StorageLike | null = defaultStorage()
): void {
  writeAll(storage, readAll(storage).filter((entry) =>
    entry.roomId !== roomId || entry.token !== token
  ));
}

export function readRoomTokenByCode(
  code: string,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now()
): string | null {
  const normalized = normalizeRoomCodeInput(code);
  if (!normalized) return null;
  const hit = pruneRoomTokenEntries(readAll(storage), now).find(
    (e) => normalizeRoomCodeInput(e.code) === normalized
  );
  return hit?.token ?? null;
}

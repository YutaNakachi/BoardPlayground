import {
  isTemporarySeat,
  pruneRoomTokenEntries,
  readRoomTokenByCode,
  readRoomTokenByRoomId,
  removeRoomToken,
  saveRoomToken,
} from "./room-token-store";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

const DAY = 24 * 60 * 60 * 1000;
const now = 10 * DAY;
const s = memoryStorage();

saveRoomToken({ roomId: "r1", code: "abc234", token: "t1" }, s, now);
assert(readRoomTokenByRoomId("r1", s, now) === "t1", "部屋 ID で読める");
assert(readRoomTokenByCode("ABC234", s, now) === "t1", "コード（大文字）で読める");
assert(readRoomTokenByCode("ａｂｃ２３４", s, now) === "t1", "全角入力でも読める");
assert(readRoomTokenByRoomId("r2", s, now) === null, "別の部屋は null");

saveRoomToken({ roomId: "r1", code: "ABC234", token: "t1b" }, s, now + 1);
assert(readRoomTokenByRoomId("r1", s, now + 1) === "t1b", "同じ部屋は上書き");

saveRoomToken({ roomId: "r9", code: "ABC234", token: "t9" }, s, now + 2);
assert(
  readRoomTokenByRoomId("r1", s, now + 2) === null,
  "同じコードの古い部屋（コード再利用）は消す"
);
assert(readRoomTokenByCode("ABC234", s, now + 2) === "t9", "新しい部屋のトークン");
removeRoomToken("r9", "previous-token", s);
assert(readRoomTokenByRoomId("r9", s, now + 2) === "t9", "退出時に別タブで発行された新しいトークンを消さない");
const exitStorage = memoryStorage();
saveRoomToken({ roomId: "r1", code: "ABC234", token: "t1" }, exitStorage, now);
saveRoomToken({ roomId: "r2", code: "DEF234", token: "t2" }, exitStorage, now);
removeRoomToken("r1", "t1", exitStorage);
assert(readRoomTokenByRoomId("r1", exitStorage, now) === null, "退出した席のトークンを消す");
assert(readRoomTokenByRoomId("r2", exitStorage, now) === "t2", "他の部屋のトークンは保持する");

assert(
  readRoomTokenByRoomId("r9", s, now + 4 * DAY) === null,
  "期限（3日）を過ぎたら使わない"
);

const many = Array.from({ length: 30 }, (_, i) => ({
  roomId: `r${i}`,
  code: `C${i}`,
  token: `t${i}`,
  savedAt: now - i,
}));
const pruned = pruneRoomTokenEntries(many, now);
assert(pruned.length === 20, "最大 20 件");
assert(pruned[0].roomId === "r0", "新しい順に残す");

const broken = {
  getItem: () => "{not json",
  setItem: () => undefined,
};
assert(readRoomTokenByRoomId("r1", broken, now) === null, "壊れた保存値でも落ちない");
assert(readRoomTokenByRoomId("r1", null, now) === null, "storage なしでも落ちない");

// 同じタブ内で localStorage の読み書きが両方禁止されている場合。
Object.defineProperty(globalThis, "window", { value: {} });
Object.defineProperty(globalThis, "localStorage", { get() { throw new Error("blocked"); } });
saveRoomToken({ roomId: "tab", code: "ABC234", token: "temporary" });
assert(isTemporarySeat("tab"), "一時保存の警告を表示");
assert(readRoomTokenByCode("ABC234") === "temporary", "画面移動中も保持");
removeRoomToken("tab", "temporary");
assert(!isTemporarySeat("tab") && !readRoomTokenByCode("ABC234"), "一時保存した席も退出時に消去");

console.log("room-token-store.test.ts: ok");

import { generateRoomCode, normalizeRoomCodeInput } from "./room-code";
import { isRoomExpired } from "./room-member";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const seen = new Set<string>();
for (let i = 0; i < 2000; i++) {
  const code = generateRoomCode();
  assert(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code), `形式: ${code}`);
  assert(normalizeRoomCodeInput(code) === code, "正規化しても変わらない");
  seen.add(code);
}
assert(seen.size > 1990, "ほぼ重複しない");
assert(generateRoomCode(8).length === 8, "長さ指定");

const now = Date.parse("2026-12-01T00:00:00Z");
assert(isRoomExpired("2026-11-30T23:59:59Z", now), "過去は期限切れ");
assert(!isRoomExpired("2026-12-01T00:00:01Z", now), "未来は有効");
assert(!isRoomExpired(null, now), "不明は期限切れ扱いにしない");
assert(!isRoomExpired("not a date", now), "壊れた値も期限切れ扱いにしない");

console.log("room-code.test.ts: ok");

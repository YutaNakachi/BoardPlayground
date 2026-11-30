import { generatePlayerToken, hashPlayerToken } from "./player-token";
import {
  findRowByToken,
  hostSeatFromRows,
  isTransientDbError,
  rosterFromQuery,
} from "./room-read";

function assert(cond: unknown, message: string) {
  if (!cond) throw new Error(message);
}

const tokenB = generatePlayerToken();

const four = [
  { player_id: "a", seat_index: 0, display_name: "ホストA", token_hash: null },
  { player_id: "b", seat_index: 1, display_name: "B", token_hash: hashPlayerToken(tokenB) },
  { player_id: "c", seat_index: 2, display_name: "C", token_hash: hashPlayerToken(generatePlayerToken()) },
  { player_id: "d", seat_index: 3, display_name: "D", token_hash: hashPlayerToken(generatePlayerToken()) },
];

const roster = rosterFromQuery(four, false);
assert(roster?.length === 4, "成功した名簿は4人");
assert(rosterFromQuery(null, true) === null, "失敗を空の席一覧にしない");
assert(rosterFromQuery(null, false)?.length === 0, "行が無い成功は空");
assert(
  roster?.every((p) => !("playerId" in p) && !("token_hash" in p)) ?? false,
  "名簿に playerId・トークンハッシュを含めない"
);
assert(roster?.every((p) => !p.isMe) ?? false, "呼び出し元不明なら isMe は全員 false");
const rosterAsB = rosterFromQuery(four, false, 1);
assert(
  rosterAsB?.filter((p) => p.isMe).map((p) => p.seatIndex).join() === "1",
  "自分の席だけ isMe"
);

assert(findRowByToken(four, tokenB)?.player_id === "b", "トークンから席を特定");
assert(findRowByToken(four, generatePlayerToken()) === null, "未知のトークンは null");
assert(findRowByToken(four, null) === null, "トークンなしは null");
assert(hostSeatFromRows(four, "a") === 0, "ホスト席");
assert(hostSeatFromRows(four, "zzz") === null, "ホスト不在は null");

assert(
  isTransientDbError({ message: "TypeError: fetch failed" }),
  "一時的な通信失敗は再試行する"
);
assert(!isTransientDbError(null), "エラーが無ければ再試行しない");
assert(
  !isTransientDbError({ message: "column does not exist", code: "42703" }),
  "スキーマエラーは一時障害ではない"
);

console.log("room-read.test.ts: ok");

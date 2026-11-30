import {
  generatePlayerToken,
  hashPlayerToken,
  isWellFormedPlayerToken,
  playerTokenMatches,
  readPlayerTokenHeader,
  PLAYER_TOKEN_HEADER,
} from "./player-token";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const a = generatePlayerToken();
const b = generatePlayerToken();
assert(isWellFormedPlayerToken(a), "発行したトークンは形式どおり");
assert(a.length === 43, "32 バイト base64url は 43 文字");
assert(a !== b, "毎回異なるトークン");

const hashA = hashPlayerToken(a);
assert(/^[0-9a-f]{64}$/.test(hashA), "ハッシュは SHA-256 hex");
assert(hashPlayerToken(a) === hashA, "ハッシュは決定的");
assert(hashA !== a, "平文を保存しない");

assert(playerTokenMatches(a, hashA), "正しいトークンは一致");
assert(!playerTokenMatches(b, hashA), "別のトークンは不一致");
assert(!playerTokenMatches(a, null), "ハッシュ未登録（旧データ）は不一致");
assert(!playerTokenMatches(null, hashA), "トークンなしは不一致");
assert(!playerTokenMatches("short", hashA), "形式不正は不一致");
assert(!playerTokenMatches(a, "abcd"), "壊れたハッシュは不一致");

assert(!isWellFormedPlayerToken("x".repeat(42)), "42 文字は不正");
assert(!isWellFormedPlayerToken(`${"x".repeat(42)}=`), "パディング付きは不正");
assert(!isWellFormedPlayerToken(12345), "文字列以外は不正");
assert(
  !isWellFormedPlayerToken("12345678-1234-4123-8123-123456789abc"),
  "playerId（UUID）はトークンとして通らない"
);

const req = new Request("http://localhost/api/rooms/x", {
  headers: { [PLAYER_TOKEN_HEADER]: ` ${a} ` },
});
assert(readPlayerTokenHeader(req) === a, "ヘッダーから読み取る");
assert(
  readPlayerTokenHeader(new Request("http://localhost/")) === null,
  "ヘッダーなしは null"
);
assert(
  readPlayerTokenHeader(
    new Request("http://localhost/", { headers: { [PLAYER_TOKEN_HEADER]: "bad" } })
  ) === null,
  "不正なヘッダーは null"
);

console.log("player-token.test.ts: ok");

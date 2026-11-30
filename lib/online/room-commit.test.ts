import { interpretCommitMoveResult } from "./room-commit";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const ok = interpretCommitMoveResult(8);
assert(ok.ok && ok.version === 8, "新しい version を返す");
const okString = interpretCommitMoveResult("9");
assert(okString.ok && okString.version === 9, "文字列の数値も受け付ける");

const conflict = interpretCommitMoveResult(null);
assert(!conflict.ok && conflict.reason === "conflict", "null は version 競合");
const garbage = interpretCommitMoveResult("x");
assert(!garbage.ok && garbage.reason === "conflict", "不正値は競合扱い（再読込させる）");

const notPlaying = interpretCommitMoveResult(-1);
assert(!notPlaying.ok && notPlaying.reason === "not-playing", "-1 は対局中でない");

console.log("room-commit.test.ts: ok");

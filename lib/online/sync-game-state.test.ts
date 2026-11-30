import type { GameState } from "./moves";
import {
  parseRoomStateRow,
  realtimeHintNeedsRefetch,
  shouldApplyRemoteGameVersion,
} from "./sync-game-state";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const gameOver = { phase: "game-over", winner: 0 } as unknown as GameState;
const playing = { phase: "playing", winner: null } as unknown as GameState;

// 単調増加の版: 新しい版だけ適用する
assert(shouldApplyRemoteGameVersion(6, 5, playing, playing), "新しい版は適用");
assert(!shouldApplyRemoteGameVersion(5, 5, playing, playing), "同じ版は適用しない");
assert(!shouldApplyRemoteGameVersion(4, 5, playing, playing), "古い版は適用しない");
// 以前の不具合: 終局（v20）の後に遅れて届いた v19 で「終局前に戻る」
assert(!shouldApplyRemoteGameVersion(19, 20, playing, gameOver), "終局後に古い進行中の版で戻らない");
// 再戦（migration 013 以降）は前局より大きい版で始まる
assert(shouldApplyRemoteGameVersion(21, 20, playing, gameOver), "再戦開始（v21）は適用");
// 移行期間の互換: 013 適用前のサーバーは再戦を v1 から始める
assert(shouldApplyRemoteGameVersion(1, 48, playing, gameOver), "旧サーバーの再戦 v1 は適用");
assert(!shouldApplyRemoteGameVersion(1, 10, playing, playing), "進行中に古い v1 は無視");
assert(!shouldApplyRemoteGameVersion(1, 1, playing, gameOver), "同じ v1 は再戦扱いしない");

// Realtime ブロードキャストは合図だけ（偽装された version で手元を進めない）
assert(realtimeHintNeedsRefetch({ version: 999999 }, 5), "大きすぎる version は取り直して確かめる");
assert(realtimeHintNeedsRefetch({ version: 6 }, 5), "新しい version は取り直す");
assert(!realtimeHintNeedsRefetch({ version: 5 }, 5), "同じ version は取り直さない");
assert(realtimeHintNeedsRefetch({ version: "5" }, 5), "不正な version は取り直す");
assert(realtimeHintNeedsRefetch({ version: 2 ** 60 }, 5), "安全でない整数は取り直す");
assert(realtimeHintNeedsRefetch(null, 5), "空の合図も取り直す");

const row = parseRoomStateRow({ state: { phase: "playing" }, version: 3, current_player: 1 });
assert(row?.version === 3 && row.currentPlayer === 1, "DB 行を取り出す");
assert(parseRoomStateRow({ state: null, version: 3 }) === null, "state なしは null");
assert(parseRoomStateRow({ state: {}, version: -1 }) === null, "負の version は null");
assert(parseRoomStateRow({ state: {}, version: 1.5 }) === null, "小数 version は null");
assert(
  parseRoomStateRow({ state: {}, version: 2, current_player: "x" })?.currentPlayer === null,
  "不正な current_player は null"
);

console.log("sync-game-state.test.ts: ok");

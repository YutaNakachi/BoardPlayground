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

assert(
  shouldApplyRemoteGameVersion(1, 48, playing, gameOver),
  "rematch v1 from finished"
);
assert(
  shouldApplyRemoteGameVersion(8, 48, playing, gameOver),
  "missed rematch v1, catch up at v8"
);
assert(
  !shouldApplyRemoteGameVersion(1, 10, playing, playing),
  "ignore stale v1 while in progress"
);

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

import {
  awaySeatKey,
  disconnectedSeats,
  getOnlineConnectionNotice,
  joinNotices,
  seatsFromPresenceState,
  setOnlineConnectionNotice,
  subscribeOnlineConnectionNotice,
} from "./connection-notice";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

assert(awaySeatKey([0, 1, 2], [0, 2], 0, true) === "1", "3人のうち1人が不在");
assert(awaySeatKey([0, 1, 2], [0, 1], 0, true) === "2", "不在の席の交代で時間を数え直す");
assert(awaySeatKey([0, 1, 2], [0], 0, false) === "", "自分の回線断");
assert(awaySeatKey([0, 1, 2], [2], 0, true) === "", "自分の在席が未確認");
assert(awaySeatKey([0, 1, 2], [0], -1, true) === "", "観戦者");
assert(awaySeatKey([0, 1, 2], [0, 1, 2], 0, true) === "", "復帰");
assert(disconnectedSeats([0, 1], [0, 1], 0).length === 0, "全員いる");
assert(disconnectedSeats([0, 1], [0], 0).join() === "1", "相手がいない");
assert(disconnectedSeats([0, 1], [1], 0).length === 0, "自分は数えない");
assert(disconnectedSeats([0, 1, 2, 3], [0, 2], 0).join() === "1,3", "4 人部屋");

assert(
  seatsFromPresenceState({ a: [{ seat: 0 }], b: [{ seat: 1 }, { seat: 1 }] }).join() === "0,1",
  "Presence から席を集める"
);
assert(
  seatsFromPresenceState({ a: [{ seat: "1" }], b: [null], c: "x", d: [{ seat: -1 }] }).length === 0,
  "不正な meta は無視"
);
assert(seatsFromPresenceState(null).length === 0, "空");

assert(joinNotices("パス", "相手の接続が切れています") === "パス · 相手の接続が切れています", "連結");
assert(joinNotices(undefined, null) === undefined, "空なら undefined");
assert(joinNotices(undefined, "x") === "x", "片方だけ");

let calls = 0;
const unsubscribe = subscribeOnlineConnectionNotice(() => {
  calls++;
});
setOnlineConnectionNotice("x");
setOnlineConnectionNotice("x");
assert(calls === 1 && getOnlineConnectionNotice() === "x", "同じ値では通知しない");
setOnlineConnectionNotice(null);
unsubscribe();
setOnlineConnectionNotice("y");
assert(calls === 2, "購読解除後は通知しない");
setOnlineConnectionNotice(null);

console.log("connection-notice.test.ts: ok");

import { canWatchGame, roomInvitePath, roomWatchPath } from "./room-invite";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

assert(roomInvitePath("reversi", "ABC234") === "/play/reversi?room=ABC234", "基本形");
assert(roomInvitePath("king-and-spy", "abc 234") === "/play/king-and-spy?room=ABC234", "コードを正規化");
assert(roomWatchPath("reversi", "abc 234") === "/play/reversi?watch=ABC234", "観戦リンクは参加リンクと別");
assert(canWatchGame("reversi"), "公開盤面のオンライン対戦を観戦できる");
assert(!canWatchGame("king-and-spy"), "手札を秘匿する対戦は観戦できない");
assert(!canWatchGame("chess"), "オンライン非対応ゲームは観戦できない");

console.log("room-invite.test.ts: ok");

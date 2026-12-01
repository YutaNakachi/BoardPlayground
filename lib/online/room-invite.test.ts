import { roomInvitePath } from "./room-invite";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

assert(roomInvitePath("reversi", "ABC234") === "/play/reversi?room=ABC234", "基本形");
assert(roomInvitePath("king-and-spy", "abc 234") === "/play/king-and-spy?room=ABC234", "コードを正規化");

console.log("room-invite.test.ts: ok");

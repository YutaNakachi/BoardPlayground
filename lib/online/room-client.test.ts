import assert from "node:assert/strict";
import { forfeitRoomMatch, leaveRoom } from "./room-client";

type Reply = { status: number; body: unknown };
const sent: string[] = [];

/** 部屋の取得と送信に、順番どおりの返事をする */
function mockServer(rooms: Reply[], posts: Reply[]) {
  sent.length = 0;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    const post = init?.method === "POST";
    if (post) sent.push(JSON.parse(String(init.body)).roundId);
    const reply = (post ? posts : rooms).shift();
    assert.ok(reply, "予定より多く通信した");
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  }) as typeof fetch;
}
const room = (roundId: string): Reply => ({ status: 200, body: { room: { roundId, status: "waiting" }, gameState: null } });
const ok: Reply = { status: 200, body: { ok: true } };
const changed: Reply = { status: 409, body: { error: "部屋の状況が変わりました" } };

async function main() {
  // 手元の識別子が古くても、いまの識別子で送る
  mockServer([room("new")], [ok]);
  await leaveRoom("r", "t", "old");
  assert.deepEqual(sent, ["new"]);

  // 読んだ直後に相手が退出しても、もう一度やり直して退出できる
  mockServer([room("a"), room("b")], [changed, ok]);
  await leaveRoom("r", "t", "a");
  assert.deepEqual(sent, ["a", "b"]);

  // やり直しは1回だけ
  mockServer([room("a"), room("b")], [changed, changed]);
  await assert.rejects(leaveRoom("r", "t", "a"), /状況が変わりました/);

  // 部屋がもう読めなくても、手元の識別子で送る
  mockServer([{ status: 404, body: {} }], [ok]);
  await leaveRoom("r", "t", "old");
  assert.deepEqual(sent, ["old"]);

  // 投了は、操作した時点の対局の識別子で送り、断られても自動ではやり直さない
  mockServer([room("new")], [changed]);
  await assert.rejects(forfeitRoomMatch("r", "t", "old", "resign"));
  assert.deepEqual(sent, ["old"]);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

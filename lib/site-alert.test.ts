import assert from "node:assert/strict";
import { checkAndAlert } from "./site-alert";

async function main() {
  const data = new Map<string, string>();
  let writes = 0;
  const store = {
    get: async (key: string) => data.get(key) ?? null,
    put: async (key: string, value: string) => {
      writes++;
      data.set(key, value);
    },
  };
  let sent: { subject: string; text: string; to: string }[] = [];
  let mailStatus = 200;
  const mail = {
    apiKey: "k",
    from: "from@example.com",
    to: "to@example.com",
    fetch: (async (_url: string, init: RequestInit) => {
      if (mailStatus === 200) sent.push(JSON.parse(init.body as string));
      return new Response("{}", { status: mailStatus });
    }) as typeof fetch,
  };
  const site = { kind: "site", text: "トップページ: 応答が 500" };
  const backup = { kind: "backup", text: "毎日の保存: 最後の保存: なし" };
  const run = async (...problems: (typeof site)[]) => {
    sent = [];
    await checkAndAlert(store, mail, async () => problems);
    return sent.map(({ subject }) => subject);
  };

  // 正常なときは何も送らず、何も書かない
  assert.deepEqual(await run(), []);
  assert.equal(writes, 0);

  // メールを送れなかったら、次の回でもう一度送る
  mailStatus = 500;
  await assert.rejects(run(site), /メール/);
  mailStatus = 200;
  assert.deepEqual(await run(site), ["【ボドパッ！】サイトが正しく表示されていません"]);
  assert.match(sent[0].text, /応答が 500/);
  assert.equal(sent[0].to, "to@example.com");

  // 止まっている間は1回だけ。別の問題が増えたらそれは知らせる
  assert.deepEqual(await run(site), []);
  assert.deepEqual(await run(site, backup), ["【ボドパッ！】バックアップが保存できていません"]);
  assert.deepEqual(await run(backup), ["【ボドパッ！】直りました: サイトが正しく表示されていません"]);
  assert.deepEqual(await run(), ["【ボドパッ！】直りました: バックアップが保存できていません"]);
  assert.deepEqual(await run(), []);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

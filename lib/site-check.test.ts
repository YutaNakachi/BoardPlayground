import assert from "node:assert/strict";

type Problem = { kind: string; text: string };
type Check = [string, string, () => Promise<void>];

async function main() {
  const { findProblems, TITLES } = await import("./site-check.mjs");
  const { planIssues } = await import("../scripts/site-check.mjs");
  const issue = (title: string, login = "github-actions[bot]") => ({ title, number: 7, user: { login } });
  const down: Problem[] = [{ kind: "site", text: "トップページ: 応答が 500" }];

  assert.deepEqual(planIssues([], []), []);
  assert.deepEqual(planIssues(down, []), [{ type: "open", title: TITLES.site, body: "- トップページ: 応答が 500" }]);
  // 止まっている間に何度も知らせない
  assert.deepEqual(planIssues(down, [issue(TITLES.site)]), []);
  assert.deepEqual(planIssues([], [issue(TITLES.site)]), [{ type: "close", number: 7 }]);
  // バックアップの issue が開いていても、サイトの停止は知らせる
  assert.equal(planIssues([...down, { kind: "backup", text: "x" }], [issue(TITLES.backup)]).length, 1);
  // ほかの人の issue で通知が止まったり、勝手に閉じたりしない
  assert.equal(planIssues(down, [issue(TITLES.site, "someone")]).length, 1);
  assert.deepEqual(planIssues([], [issue(TITLES.site, "someone")]), []);

  // 1回だけの失敗は知らせず、続けて失敗したら知らせる
  let calls = 0;
  const flaky: Check = ["site", "一時的", async () => {
    if (calls++ === 0) throw new Error("x");
  }];
  const dead: Check = ["site", "停止", async () => {
    throw new Error("応答が 500");
  }];
  assert.deepEqual(await findProblems("https://site.test", [flaky, dead], 0), [{ kind: "site", text: "停止: 応答が 500" }]);
  assert.equal(calls, 2);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

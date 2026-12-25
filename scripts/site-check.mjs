// 公開中のサイトを外から確かめ、止まっていたら GitHub の issue で知らせる（.github/workflows/site-check.yml）。
// 手元で確認だけするとき: node scripts/site-check.mjs
import { pathToFileURL } from "node:url";
import { findProblems, TITLES } from "../lib/site-check.mjs";

const SITE = process.env.SITE_URL || "https://bodopa.com";
const BOT = "github-actions[bot]";

/** 止まっている間は1件だけ開いておき、直ったら閉じる */
export function planIssues(problems, openIssues) {
  return Object.entries(TITLES).flatMap(([kind, title]) => {
    const found = problems.filter((problem) => problem.kind === kind);
    // 公開リポジトリなので、ほかの人が立てた同じ題名の issue は数えない
    const open = openIssues.find((issue) => issue.title === title && issue.user.login === BOT);
    if (found.length > 0 && !open) return [{ type: "open", title, body: found.map(({ text }) => `- ${text}`).join("\n") }];
    if (found.length === 0 && open) return [{ type: "close", number: open.number }];
    return [];
  });
}

async function github(method, path, body) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`GitHub への連絡に失敗 (${res.status}) ${await res.text()}`);
  return res.json();
}

async function openIssue(title, body) {
  const owner = process.env.GITHUB_REPOSITORY_OWNER;
  const issue = await github("POST", "issues", { title, body: `${body}\n\n${SITE}\n直ると自動で閉じます。`, assignees: [owner] });
  console.log(`issue を開きました: #${issue.number}`);
  return issue.number;
}

async function closeIssue(number, comment) {
  await github("POST", `issues/${number}/comments`, { body: comment });
  await github("PATCH", `issues/${number}`, { state: "closed" });
  console.log(`issue を閉じました: #${number}`);
}

async function main() {
  if (process.env.TEST_NOTIFICATION === "true") {
    const number = await openIssue("通知のテスト", "- これはテストです。サイトは止まっていません。");
    await closeIssue(number, "テストを終わりました。");
    return;
  }
  const problems = await findProblems(SITE);
  console.log(problems.length ? problems.map(({ text }) => `✗ ${text}`).join("\n") : "すべて正常です");
  if (!process.env.GITHUB_TOKEN) return;
  const openIssues = await github("GET", `issues?state=open&per_page=100&creator=${encodeURIComponent(BOT)}`);
  for (const step of planIssues(problems, openIssues)) {
    if (step.type === "open") await openIssue(step.title, step.body);
    else await closeIssue(step.number, "直ったことを確認しました。");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

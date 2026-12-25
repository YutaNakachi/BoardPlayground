// 公開中のサイトを外から確かめ、止まっていたら GitHub の issue で知らせる（.github/workflows/site-check.yml）。
// 手元で確認だけするとき: node scripts/site-check.mjs
import { pathToFileURL } from "node:url";

const SITE = process.env.SITE_URL || "https://bodopa.com";
const TRIES = 3;
const WAIT_MS = 30_000;
const BOT = "github-actions[bot]";

export const TITLES = {
  site: "サイトが正しく表示されていません",
  backup: "バックアップが保存できていません",
};

async function get(path) {
  const res = await fetch(new URL(path, SITE), {
    signal: AbortSignal.timeout(20_000),
    headers: { "user-agent": "bodopa-site-check" },
  });
  if (res.status !== 200) throw new Error(`応答が ${res.status}`);
  return res;
}

const expect = (ok, message) => {
  if (!ok) throw new Error(message);
};

const CHECKS = [
  ["site", "トップページ", async () => {
    const html = await (await get("/")).text();
    expect(html.includes("ボドパッ"), "中身が違う");
    const script = html.match(/\/_next\/static\/[^"\\]+\.js/)?.[0];
    expect(script, "動かすためのファイルが見つからない");
    await (await get(script)).arrayBuffer();
  }],
  ["site", "遊ぶページ", async () => expect((await (await get("/play/gomoku")).text()).includes("五目並べ"), "中身が違う")],
  ["site", "オンライン対戦のデータベース", async () => expect((await (await get("/api/status")).json()).online === true, "つながらない")],
  ["site", "遊ばれた数", async () => expect(Object.keys((await (await get("/api/stats/games")).json()).counts ?? {}).length > 0, "数が取れない")],
  ["backup", "毎日の保存", async () => {
    const { ok, createdAt } = await (await get("/api/backup-status")).json();
    expect(ok === true, `最後の保存: ${createdAt ?? "なし"}`);
  }],
];

/** 一時的な通信の乱れで知らせないよう、続けて失敗したものだけを返す */
export async function findProblems(checks = CHECKS, waitMs = WAIT_MS) {
  let rest = checks;
  let problems = [];
  for (let i = 0; i < TRIES && rest.length > 0; i++) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
    const results = await Promise.all(
      rest.map(async (check) => {
        try {
          await check[2]();
          return null;
        } catch (error) {
          return { kind: check[0], text: `${check[1]}: ${error instanceof Error ? error.message : error}` };
        }
      }),
    );
    problems = results.filter(Boolean);
    rest = rest.filter((_, index) => results[index]);
  }
  return problems;
}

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
  const problems = await findProblems();
  console.log(problems.length ? problems.map(({ text }) => `✗ ${text}`).join("\n") : "すべて正常です");
  if (!process.env.GITHUB_TOKEN) return;
  const openIssues = await github("GET", `issues?state=open&per_page=100&creator=${encodeURIComponent(BOT)}`);
  for (const step of planIssues(problems, openIssues)) {
    if (step.type === "open") await openIssue(step.title, step.body);
    else await closeIssue(step.number, "直ったことを確認しました。");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

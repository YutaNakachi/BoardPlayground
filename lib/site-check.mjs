// 公開中のサイトを外から確かめる。GitHub Actions（scripts/site-check.mjs）と Cloudflare の定期実行（lib/site-alert.ts）で使う。
// GitHub Actions では npm ci をせずに node で直接動かすため、TypeScript やほかのファイルに頼らない。
const TRIES = 3;
const WAIT_MS = 30_000;

export const TITLES = {
  site: "サイトが正しく表示されていません",
  backup: "バックアップが保存できていません",
};

async function get(site, path) {
  const res = await fetch(new URL(path, site), {
    signal: AbortSignal.timeout(20_000),
    headers: { "user-agent": "bodopa-site-check" },
  });
  if (res.status !== 200) throw new Error(`応答が ${res.status}`);
  return res;
}

const expect = (ok, message) => {
  if (!ok) throw new Error(message);
};

const checksFor = (site) => [
  ["site", "トップページ", async () => {
    const html = await (await get(site, "/")).text();
    expect(html.includes("ボドパッ"), "中身が違う");
    const script = html.match(/\/_next\/static\/[^"\\]+\.js/)?.[0];
    expect(script, "動かすためのファイルが見つからない");
    await (await get(site, script)).arrayBuffer();
  }],
  ["site", "遊ぶページ", async () => expect((await (await get(site, "/play/gomoku")).text()).includes("五目並べ"), "中身が違う")],
  ["site", "オンライン対戦のデータベース", async () => expect((await (await get(site, "/api/status")).json()).online === true, "つながらない")],
  ["site", "遊ばれた数", async () => expect(Object.keys((await (await get(site, "/api/stats/games")).json()).counts ?? {}).length > 0, "数が取れない")],
  ["backup", "毎日の保存", async () => {
    const { ok, createdAt } = await (await get(site, "/api/backup-status")).json();
    expect(ok === true, `最後の保存: ${createdAt ?? "なし"}`);
  }],
];

/** 一時的な通信の乱れで知らせないよう、続けて失敗したものだけを返す */
export async function findProblems(site, checks = checksFor(site), waitMs = WAIT_MS) {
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

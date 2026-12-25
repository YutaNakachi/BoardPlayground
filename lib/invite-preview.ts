/**
 * 招待リンク・観戦リンクを LINE や X などに送ったときに出る、タイトルと説明。
 * プレイ画面はビルド時に1つだけ作るので、リンクのときの文言は入口（cloudflare/worker.mjs）で差し替える。
 */
export type InvitePreview = { title: string; description: string; url: string };

/** @param titles プレイ画面のパス → ゲーム名（オンライン対応のゲームだけ。cf:build のときに作る） */
export function invitePreview(requestUrl: string, titles: Record<string, string>): InvitePreview | null {
  const { origin, pathname, searchParams } = new URL(requestUrl);
  const game = Object.hasOwn(titles, pathname) ? titles[pathname] : undefined;
  if (!game) return null;
  const kind = searchParams.has("room") ? "room" : "watch";
  const code = searchParams.get(kind) ?? "";
  if (!/^[A-Za-z0-9]{6}$/.test(code)) return null;
  const url = `${origin}${pathname}?${kind}=${code}`;
  if (pathname.startsWith("/en/")) {
    return kind === "room"
      ? { url, title: `You're invited to play ${game}`, description: "Open the link and enter your name to join. Free, with no sign-up or app needed." }
      : { url, title: `Watch a game of ${game}`, description: "Open the link to watch the game live. Free, with no sign-up or app needed." };
  }
  return kind === "room"
    ? { url, title: `「${game}」の対戦に誘われています`, description: "リンクを開いて名前を入れるだけで参加できます。無料・登録不要、アプリも要りません。" }
    : { url, title: `「${game}」の対局を観戦できます`, description: "リンクを開くと、対局の様子をそのまま見られます。無料・登録不要、アプリも要りません。" };
}

/**
 * 自動操作のブラウザ（公開前後の動作確認など）からの通信か。
 * 確認で遊んだ分がプレイ数・ランキングに混ざらないように使う。
 * 自己申告の名前を見るだけなので、不正な水増しを防ぐものではない。
 */
export function isAutomatedBrowser(request: Request): boolean {
  return /HeadlessChrome|Playwright/i.test(request.headers.get("user-agent") ?? "");
}

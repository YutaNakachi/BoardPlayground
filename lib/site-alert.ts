/**
 * Cloudflare の定期実行（cloudflare/worker.mjs）でサイトを確かめ、止まったとき・直ったときにメールで知らせる。
 * 止まっている間に何度も送らないよう、知らせ済みの種類を KV に残す。
 */
import { findProblems, TITLES } from "./site-check.mjs";
import { formatContactFrom } from "./contact/resend-send";
import { SITE_NAME, SITE_URL } from "./site";
import type { BackupStore } from "./stats/backup";

type Kind = keyof typeof TITLES;
type Problem = { kind: string; text: string };
export type Mail = { apiKey: string; from: string; to: string; fetch?: typeof fetch };

const STATE_KEY = "site-alert";
const KINDS = Object.keys(TITLES) as Kind[];

export async function sendMail(mail: Mail, subject: string, text: string): Promise<void> {
  const res = await (mail.fetch ?? fetch)("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${mail.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ from: formatContactFrom(mail.from), to: mail.to, subject: `【${SITE_NAME}】${subject}`, text }),
  });
  if (!res.ok) throw new Error(`メールを送れませんでした (${res.status})`);
}

export async function checkAndAlert(
  store: BackupStore,
  mail: Mail,
  find: () => Promise<Problem[]> = () => findProblems(SITE_URL),
): Promise<string> {
  const problems = await find();
  const saved = await store.get(STATE_KEY);
  let alerted: string[] = saved ? JSON.parse(saved) : [];
  for (const kind of KINDS) {
    const found = problems.filter((problem) => problem.kind === kind);
    const known = alerted.includes(kind);
    if (found.length > 0 === known) continue;
    if (known) await sendMail(mail, `直りました: ${TITLES[kind]}`, `正常に戻ったことを確認しました。\n\n${SITE_URL}`);
    else await sendMail(mail, TITLES[kind], `${found.map(({ text }) => `・${text}`).join("\n")}\n\n${SITE_URL}\n直ったらもう一度お知らせします。`);
    // 送れたものだけを記録する。送れなかったときは次の回でもう一度送る
    alerted = known ? alerted.filter((item) => item !== kind) : [...alerted, kind];
    await store.put(STATE_KEY, JSON.stringify(alerted));
  }
  return problems.length ? problems.map(({ text }) => text).join(" / ") : "ok";
}

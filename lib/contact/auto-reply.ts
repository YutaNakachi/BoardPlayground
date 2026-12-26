/** 送信者向け受付確認メール */
import { SITE_NAME, SITE_URL } from "@/lib/site";

export function buildContactAutoReplySubject(): string {
  return `【${SITE_NAME}】お問い合わせを受け付けました`;
}

/** 受付確認メール末尾の署名（プレーンテキスト。`--` 単独行は Gmail が署名として折りたたむため使わない） */
export function buildContactAutoReplySignature(): string {
  return ["────────────────", SITE_NAME, SITE_URL].join("\n");
}

export function buildContactAutoReplyText(name: string): string {
  const greeting = name ? `${name} 様` : "お客様";
  return [
    greeting,
    "",
    `${SITE_NAME} へのお問い合わせを受け付けました。`,
    "内容を確認のうえ、必要に応じてご入力いただいたメールアドレス宛にご連絡します。",
    "返信までお時間をいただく場合があります。",
    "",
    "このメールは、お問い合わせを受け付けたことをお知らせする自動返信です。このメールアドレスへの返信はお受けできません。",
    "お急ぎの場合は、改めてサイトのお問い合わせフォームからご連絡ください。",
    "",
    buildContactAutoReplySignature(),
  ].join("\n");
}

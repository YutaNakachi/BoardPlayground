import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/components/AppLink";
import { BackToHomeLink } from "@/components/BackToHomeLink";
import { PageContainer } from "@/components/PageContainer";
import { JsonLd } from "@/components/seo/JsonLd";
import { reactNodeToText } from "@/lib/react-text";
import { buildPageMetadata, faqPageJsonLd } from "@/lib/seo";
import { SITE_CONTACT_PATH, SITE_GUIDE_PATH, SITE_HELP_PATH, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "ヘルプ",
  description: `${SITE_NAME}のよくある質問（ランキング・オンライン対戦・表示について）`,
  path: SITE_HELP_PATH,
});

type FaqItem = { question: string; answer: ReactNode };

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "登録やログインは必要ですか？",
    answer: "不要です。ブラウザでページを開くだけで遊べます。",
  },
  {
    question: "プレイ回数ランキングはどう数えられますか？",
    answer:
      "プレイ画面でゲームを開始したタイミングで1回カウントされます。日本時間（JST）の日付で集計し、週間・月間などの期間別ランキングを表示します。統計用のサーバー設定が有効なときのみ記録・表示されます。",
  },
  {
    question: "オンライン対戦の部屋はどう使いますか？",
    answer:
      "オンライン対応のゲームでは、プレイ画面で「オンライン」を選びます。部屋を作った人（ホスト）は、表示されたコードを相手に伝えます。参加する人は「部屋に入る」でコードとプレイヤー名を入力します。合言葉を設定した部屋もあります。ルドーやネビュラ・リンクなど一部のゲームは、ホストが部屋の人数を選べます。全員そろったらホストがゲームを開始します。2人の対局は、盤の下の「投了」で途中で終えられます。相手の接続が切れてから3分たっても相手が戻らないときは、勝敗なしで終えることもできます。",
  },
  {
    question: "「オンライン可」の表示が出ない・オンラインタブがない",
    answer:
      "オンライン対戦はサーバーの設定が有効なときだけ利用できます。未設定や障害時は、一覧の「オンライン可」バッジ・絞り込み・プレイ画面のオンライン切替は表示されません。ローカル対戦は引き続き利用できます。",
  },
  {
    question: "1台の端末を使って2人で遊ぶには？",
    answer:
      "プレイ画面で「ローカル」を選び、「ゲーム開始」を押します。画面の案内に従って、交代で操作してください。",
  },
  {
    question: "不具合や要望を伝えたい",
    answer: (
      <>
        サイト上の
        <Link href={SITE_CONTACT_PATH} className="text-accent hover:underline">
          お問い合わせフォーム
        </Link>
        からご連絡ください。
      </>
    ),
  },
];

export default function HelpPage() {
  return (
    <PageContainer>
      <BackToHomeLink />
      <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight">ヘルプ</h1>
      <p className="mt-4 leading-relaxed text-slate-300">
        {SITE_NAME}のよくある質問です。概要は
        <Link href={SITE_GUIDE_PATH} className="text-accent hover:underline">
          このサイトについて
        </Link>
        もご覧ください。
      </p>

      <dl className="mt-10 space-y-8">
        {FAQ_ITEMS.map((item) => (
          <div key={item.question}>
            <dt className="text-lg font-semibold text-white">{item.question}</dt>
            <dd className="mt-2 leading-relaxed text-slate-300">{item.answer}</dd>
          </div>
        ))}
      </dl>

      <JsonLd
        data={faqPageJsonLd(
          FAQ_ITEMS.map((item) => ({
            question: item.question,
            answer: reactNodeToText(item.answer),
          }))
        )}
      />
    </PageContainer>
  );
}

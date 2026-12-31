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
    question: "ランキングのプレイ回数はどう数えますか？",
    answer:
      "ゲームを始めるたびに1回と数えます。日本時間（JST）の日付で集計し、週間・月間などの期間別ランキングを表示します。統計用のサーバー設定が有効なときのみ記録・表示されます。",
  },
  {
    question: "オンライン対戦の部屋はどう使いますか？",
    answer:
      "オンライン対応のゲームでは、プレイ画面で「オンライン」を選びます。部屋を作った人（ホスト）は、表示されたコードを相手に伝えます。参加する人は「部屋に入る」でコードとプレイヤー名を入力します。全員そろったらホストがゲームを開始します。",
  },
  {
    question: "招待した部屋が満員になったら、人数を増やせますか？",
    answer:
      "待機中のホストは、ネビュラ・リンクとルドーでは2〜4人、平均の裏側の通常戦では2〜5人に変更できます。招待リンクはそのまま使えます。満員と表示された方は、人数の変更後に「空席を確認する」を押してください。",
  },
  {
    question: "待機中に参加者やホストが戻らないときは？",
    answer:
      "通信が途切れて90秒たつと再接続待ちになります。3分たっても戻らない場合、ホストはその人の席を空けられます。ホストが不在なら、ほかの参加者がホストを引き継げます。引き継いだだけでは元のホストの席は残ります。",
  },
  {
    question: "オンライン対戦中に接続が切れたら？",
    answer:
      "参加したときと同じアプリ・ブラウザで招待リンクを開いてください。席を確保したあとで読み込みに失敗した場合は「この部屋に再接続する」を押します。参加者が戻らず、手も進まないまま3分たつと、残った人は勝敗なしで対局を終えられます。2人の対局では、盤の下の「投了」で相手の勝ちにすることもできます。",
  },
  {
    question: "「オンライン可」や「オンライン」が表示されないのはなぜですか？",
    answer:
      "オンライン対戦はサーバーの設定が有効なときだけ利用できます。設定が済んでいないときや障害が起きているときは、一覧の「オンライン可」の表示と絞り込み項目、プレイ画面の「オンライン」が表示されません。ローカル対戦は引き続き利用できます。",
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

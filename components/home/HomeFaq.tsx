import { HomeSection } from "@/components/home/HomeSection";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageJsonLd, type FaqEntry } from "@/lib/seo";
import { SITE_HELP_PATH } from "@/lib/site";

/** トップのよくある質問。内容は app/help/page.tsx・app/guide/page.tsx と食い違わないようにする */
const HOME_FAQ: readonly FaqEntry[] = [
  {
    question: "料金はかかりますか？",
    answer: "かかりません。すべてのゲームを無料で遊べます。",
  },
  {
    question: "会員登録やアプリのインストールは必要ですか？",
    answer: "どちらも不要です。ブラウザでページを開くだけで遊べます。",
  },
  {
    question: "友だちとオンライン対戦するには？",
    answer:
      "「オンライン可」のゲームで、プレイ画面の「オンライン」を選んで部屋を作ります。表示された部屋コードか招待リンクを相手に送り、相手が部屋に入ったらホストがゲームを開始します。",
  },
  {
    question: "スマホやタブレットでも遊べますか？",
    answer:
      "遊べます。スマホ・タブレット・パソコンのブラウザに対応しています。1台の端末を交代で使うローカル対戦なら、その場にいる人どうしで遊べます。",
  },
  {
    question: "1人でも遊べますか？",
    answer:
      "1人用のゲームのほか、「CPU対戦可」のゲームではプレイ準備でCPU対戦を選べます。CPUが相手の手番を進めるので、ルールを覚えたいときにも便利です。",
  },
];

/** トップの「よくある質問」（FAQPage の JSON-LD 付き） */
export function HomeFaq() {
  return (
    <HomeSection
      id="home-faq-heading"
      title="よくある質問"
      more={{ href: SITE_HELP_PATH, label: "ヘルプを見る" }}
    >
      <dl className="divide-y divide-surface-border overflow-hidden rounded-2xl border border-surface-border bg-surface-raised/70">
        {HOME_FAQ.map((item) => (
          <div key={item.question} className="px-4 py-4 sm:px-5">
            <dt className="font-semibold text-fg">{item.question}</dt>
            <dd className="mt-1.5 text-sm leading-relaxed text-fg-muted">{item.answer}</dd>
          </div>
        ))}
      </dl>
      <JsonLd data={faqPageJsonLd(HOME_FAQ)} />
    </HomeSection>
  );
}

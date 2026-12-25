import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { BackToHomeLink } from "@/components/BackToHomeLink";
import { PageContainer } from "@/components/PageContainer";
import {
  ORIGIN_LABEL,
  type GameOrigin,
} from "@/lib/games";
import {
  SITE_CONTACT_PATH,
  SITE_HELP_PATH,
  SITE_NAME,
  SITE_RANKING_PATH,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "このサイトについて",
  description: `${SITE_NAME}の使い方・無料プレイ・オンライン対戦・ランキングの概要`,
};

const ORIGIN_KEYS: GameOrigin[] = ["original", "classic", "tribute", "fiction"];

const ORIGIN_GUIDE_DESCRIPTION: Record<GameOrigin, string> = {
  original: "当サイトで企画・公開している独自ルールのゲームです。",
  classic:
    "長い年月を経て広く知られた、伝統的なボードゲームです。当サイトではルールの説明と、ブラウザで遊べる画面を提供しています。",
  tribute:
    "身近な市販ボードゲームの体験に近いルールを、当サイト独自に再現した非公式プレイ版です。公式商品・権利者提供ではありません。",
  fiction:
    "漫画・小説・アニメ・映画などに登場するゲームと、それをもとにしたボドパッ！版です。作中で描かれていないルールを補ったり、遊び方をアレンジしたりしています。",
};

export default function GuidePage() {
  return (
    <PageContainer>
      <BackToHomeLink />
      <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight">このサイトについて</h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-300">
        {SITE_NAME}は、ブラウザですぐ遊べるボードゲームの遊び場です。アカウント登録やアプリのインストールは不要で、無料で利用できます。
      </p>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold text-white">遊び方の基本</h2>
        <ul className="list-disc space-y-2 pl-5 leading-relaxed text-slate-300">
          <li>
            トップの一覧でゲームカードを選ぶと、プレイの準備画面へ進みます。ルールを先に読む場合はカード上の「ルール」から詳細ページへ行き、そこから「遊ぶ！」でプレイ画面へ進めます。
          </li>
          <li>同じ画面で交代して操作する<strong className="font-medium text-slate-200">ローカル対戦</strong>が基本です。2人以上で1台の端末を共有して遊べます。</li>
          <li>
            一覧に<strong className="font-medium text-slate-200">CPU対戦可</strong>とあるゲームでは、プレイ準備で
            <strong className="font-medium text-slate-200">CPU対戦</strong>
            を選べます。CPUが相手の手番を進めるので、1人でも雰囲気を味わえます。本格的な対戦向けではなく、ルールや手触りを試す
            <strong className="font-medium text-slate-200">おまけ程度</strong>
            の機能です。
          </li>
          <li>対応ゲームでは、プレイ画面で<strong className="font-medium text-slate-200">オンライン</strong>を選び、部屋コードで離れた相手と対戦できます（サイトのオンライン機能が有効な場合）。</li>
        </ul>
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold text-white">ゲームの種類</h2>
        <p className="leading-relaxed text-slate-300">
          一覧では次のラベルで分類しています。
        </p>
        <ul className="list-disc space-y-2 pl-5 leading-relaxed text-slate-300">
          {ORIGIN_KEYS.map((key) => (
            <li key={key}>
              <span className="font-medium text-slate-200">{ORIGIN_LABEL[key]}</span>
              —{" "}
              {ORIGIN_GUIDE_DESCRIPTION[key]}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold text-white">プレイ回数ランキング</h2>
        <p className="leading-relaxed text-slate-300">
          ゲーム開始時にプレイ回数がカウントされます（日本時間の日付で集計）。統計機能が有効なときは
          <Link href={SITE_RANKING_PATH} className="text-accent hover:underline">
            ランキングページ
          </Link>
          で確認できます。
        </p>
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold text-white">もっと詳しく</h2>
        <p className="leading-relaxed text-slate-300">
          よくある質問は
          <Link href={SITE_HELP_PATH} className="text-accent hover:underline">
            ヘルプ
          </Link>
          をご覧ください。お問い合わせは
          <Link href={SITE_CONTACT_PATH} className="text-accent hover:underline">
            お問い合わせフォーム
          </Link>
          をご利用ください。
        </p>
      </section>
    </PageContainer>
  );
}

import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/PageContainer";
import {
  GAME_ORIGIN_ORDER,
  ORIGIN_LABEL,
  getAllGames,
} from "@/lib/games";
import { SHOW_ABOUT_PAGE, SITE_NAME } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  if (!SHOW_ABOUT_PAGE) {
    return { title: "ページが見つかりません" };
  }

  return {
    title: "制作代行について",
    description:
      "オリジナルのボードゲームを、ルール作りからブラウザで遊べるゲームの制作までお引き受けします。",
  };
}

export default function AboutPage() {
  if (!SHOW_ABOUT_PAGE) {
    notFound();
  }

  const games = getAllGames();

  return (
    <PageContainer>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">制作代行について</h1>
      <p className="mt-4 leading-relaxed text-slate-300">
        {SITE_NAME}
        では、オリジナルのゲームや掲載許可を得たゲーム、商標を使わない伝統的なボードゲームをブラウザで遊べます。ココナラでは、ボードゲームの制作をお引き受けします。アイデアを伺い、ルールを組み立て、ブラウザで遊べる形に仕上げます。ご依頼から納品までのやりとりはココナラで行います。このサイトでは制作例を実際に遊んでいただけます。
      </p>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold">できること</h2>
        <ul className="list-disc space-y-2 pl-5 text-slate-300">
          <li>人数・時間・勝利条件を明確にしたルール設計</li>
          <li>例外や同点のときの決め方も記した仕様書</li>
          <li>1台の端末で交代して遊べるブラウザゲームの制作</li>
        </ul>
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold">料金の目安</h2>
        <ul className="list-disc space-y-2 pl-5 text-slate-300">
          <li>ライト：カードを出したり駒を置いたりする、ルールがシンプルなゲーム（目安15分）</li>
          <li>スタンダード：ラウンドごとに進めたり、手札を相手に隠したりする中規模のゲーム</li>
          <li>フル：いくつかの段階に分けて遊ぶゲームや、専用の盤を使うゲームなど、ルールが複雑なもの</li>
        </ul>
        <p className="text-sm text-fg-subtle">
          正式な金額はココナラの出品ページで提示します。工数はヒアリング後に確定します。
        </p>
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold">権利</h2>
        <p className="leading-relaxed text-slate-300">
          既存市販ゲームの無許可なルール再現はお受けしません。依頼者オリジナル、または権利者の許可がある内容に限ります。納品物の利用条件はココナラの取引画面と納品時の権利メモに従います。
        </p>
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold">公開ゲーム</h2>
        <p className="leading-relaxed text-slate-300">
          このサイトでは、制作例のほかにクラシックゲームも遊べます。遊んで雰囲気を確かめてからご相談ください。
        </p>
        {GAME_ORIGIN_ORDER.map((origin) => {
          const group = games.filter((game) => game.origin === origin);
          if (group.length === 0) return null;
          return (
            <div key={origin} className="space-y-2">
              <h3 className="text-sm font-medium text-fg-muted">
                {ORIGIN_LABEL[origin]}
              </h3>
              <ul className="space-y-2">
                {group.map((game) => (
                  <li key={game.slug}>
                    <Link
                      href={`/games/${game.slug}`}
                      className="text-accent transition hover:text-accent-hover"
                    >
                      {game.title}
                    </Link>
                    <span className="text-sm text-fg-subtle">
                      {" "}
                      — {game.players}人 · 約{game.durationMinutes}分
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <Link href="/" className="inline-flex text-sm text-fg-muted transition hover:text-white">
          ゲーム一覧を見る
        </Link>
      </section>
    </PageContainer>
  );
}

import Link from "next/link";
import { HomeSection } from "@/components/home/HomeSection";
import { categoryPath } from "@/lib/categories";
import { SITE_NAME } from "@/lib/site";

type Feature = {
  title: string;
  body: string;
  link: { href: string; label: string };
};

const FEATURES: readonly Feature[] = [
  {
    title: "無料・登録不要",
    body: "会員登録もアプリのインストールもいりません。ページを開いたらすぐに遊べます。",
    link: { href: categoryPath("quick"), label: "10分以内で遊べるゲーム" },
  },
  {
    title: "友だちとオンライン対戦",
    body: "部屋を作って招待リンクを送れば、離れた友だちとも対戦できます。観戦用のリンクで対局を見てもらうこともできます。",
    link: { href: categoryPath("online"), label: "オンライン対戦できるゲーム" },
  },
  {
    title: "CPU対戦",
    body: "相手がいないときは、CPUが相手の手番を進めてくれます。ルールを覚えたり、手触りを試したりするのにぴったりです。",
    link: { href: categoryPath("cpu"), label: "CPUと対戦できるゲーム" },
  },
  {
    title: "スマホでも遊べる",
    body: "スマホ・タブレット・パソコンのブラウザで動きます。1台を交代で使えば、その場にいるみんなで遊べます。",
    link: { href: categoryPath("party"), label: "3人以上で遊べるゲーム" },
  },
];

/** トップの「ボドパッ！とは」と特徴カード */
export function HomeAbout() {
  return (
    <HomeSection id="home-about-heading" title={`${SITE_NAME}とは`}>
      <p className="max-w-3xl leading-relaxed text-fg-muted">
        {SITE_NAME}は、ブラウザで無料で遊べるボードゲームの遊び場です。会員登録やインストールは不要で、スマホからでもすぐに始められます。リバーシや五目並べのような昔ながらのクラシックゲームに加えて、ここでしか遊べないオリジナルゲームもそろっています。
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((feature) => (
          <li
            key={feature.title}
            className="flex flex-col rounded-2xl border border-surface-border bg-surface-raised/70 p-4 sm:p-5"
          >
            <h3 className="text-base font-bold text-fg">{feature.title}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">{feature.body}</p>
            <Link
              href={feature.link.href}
              className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-accent transition hover:underline"
            >
              {feature.link.label}
              <span aria-hidden className="ml-1">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

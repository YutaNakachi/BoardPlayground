import { HomeHeroActions } from "@/components/home/HomeHeroActions";
import { SITE_NAME, SITE_NAME_EN } from "@/lib/site";

type Props = {
  playableSlugs: string[];
  soloHref?: string;
};

/** トップのコンパクトなヒーロー。モバイルでも最初のカードが折り返し付近に見える高さに抑える */
export function HomeHero({ playableSlugs, soloHref }: Props) {
  return (
    <section
      aria-labelledby="home-hero-title"
      className="relative mb-6 overflow-hidden rounded-2xl border border-surface-border bg-surface-raised/70 px-4 py-4 sm:mb-8 sm:px-8 sm:py-7"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-accent/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-accent-warm/10 blur-3xl"
      />
      <div className="relative">
        <p className="mb-1 text-xs font-semibold tracking-wide text-accent max-sm:hidden">
          {SITE_NAME} · {SITE_NAME_EN}
        </p>
        <h1
          id="home-hero-title"
          className="font-display text-2xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl"
        >
          <span className="inline-block">
            ブラウザで{" "}<span className="text-accent">パッ！</span>
          </span>{" "}
          <span className="inline-block">と遊べる</span>
          <span className="inline-block">ボードゲーム</span>
        </h1>
        <p className="mt-1.5 text-sm text-fg-muted sm:mt-2 sm:text-base">
          <span className="inline-block">登録不要・インストール不要！</span>
          <span className="inline-block">ブラウザだけですぐに遊べる！</span>
        </p>
        <div className="mt-4 sm:mt-5">
          <HomeHeroActions playableSlugs={playableSlugs} soloHref={soloHref} />
        </div>
      </div>
    </section>
  );
}

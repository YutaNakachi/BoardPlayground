import Link from "@/components/AppLink";
import type { ReactNode } from "react";

type Props = {
  /** 見出しの id（aria-labelledby 用） */
  id: string;
  title: string;
  /** 見出し右の「もっと見る」リンク */
  more?: { href: string; label: string };
  children: ReactNode;
};

/** トップのカタログ下に並べる案内セクション（h2 + 本文） */
export function HomeSection({ id, title, more, children }: Props) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id={id} className="scroll-mt-20 font-display text-xl font-extrabold tracking-tight sm:text-2xl">
          {title}
        </h2>
        {more ? (
          <Link
            href={more.href}
            className="inline-flex min-h-11 items-center text-sm font-medium text-accent transition hover:underline"
          >
            {more.label}
            <span aria-hidden className="ml-1">
              →
            </span>
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, type BreadcrumbItem } from "@/lib/seo";

type Props = {
  /** 先頭はトップ、末尾は現在のページ */
  items: readonly BreadcrumbItem[];
  className?: string;
};

/** 表示用パンくずと BreadcrumbList の JSON-LD をまとめて出す */
export function Breadcrumbs({ items, className = "mb-6" }: Props) {
  return (
    <>
      <nav aria-label="パンくずリスト" className={className}>
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-slate-400">
          {items.map((item, index) => {
            const last = index === items.length - 1;
            return (
              <li key={item.path} className="inline-flex items-center gap-1.5">
                {last ? (
                  <span aria-current="page" className="text-slate-300">
                    {item.name}
                  </span>
                ) : (
                  <>
                    <Link href={item.path} className="transition hover:text-white">
                      {item.name}
                    </Link>
                    <span aria-hidden className="text-slate-600">
                      ›
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <JsonLd data={breadcrumbJsonLd(items)} />
    </>
  );
}

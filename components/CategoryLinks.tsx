import Link from "@/components/AppLink";
import { categoryPath, type CategoryDef } from "@/lib/categories";

type Props = {
  categories: readonly CategoryDef[];
  /** 現在のカテゴリ（強調表示してリンクにしない） */
  currentKey?: string;
  counts?: Readonly<Record<string, number>>;
};

const LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-surface-border bg-surface-overlay px-3.5 text-sm text-fg transition hover:border-accent/50 hover:bg-accent/10 hover:text-white";
const CURRENT_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-accent/60 bg-accent/15 px-3.5 text-sm font-medium text-white";

export function CategoryLinks({ categories, currentKey, counts }: Props) {
  return (
    <ul className="flex flex-wrap gap-2">
      {categories.map((category) => {
        const count = counts?.[category.key];
        const body = (
          <>
            {category.label}
            {count != null ? (
              <span className="text-xs tabular-nums text-fg-muted">{count}</span>
            ) : null}
          </>
        );
        return (
          <li key={category.key}>
            {category.key === currentKey ? (
              <span className={CURRENT_CLASS} aria-current="page">
                {body}
              </span>
            ) : (
              <Link href={categoryPath(category.key)} className={LINK_CLASS}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

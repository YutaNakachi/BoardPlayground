import type { Metadata } from "next";
import { CategoryLinks } from "@/components/CategoryLinks";
import { PageContainer } from "@/components/PageContainer";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  CATEGORY_GROUP_LABEL,
  CATEGORY_GROUP_ORDER,
  CATEGORY_INDEX_PATH,
  categoryPath,
  getCategoryGames,
  getVisibleCategories,
} from "@/lib/categories";
import { buildPageMetadata, itemListJsonLd } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "カテゴリから探す｜人数・遊び方・ジャンル別ボードゲーム",
  description: `${SITE_NAME}の無料ボードゲームを、2人用・1人用・CPU対戦・オンライン対戦・短時間・ジャンルなどのカテゴリから探せます。登録不要でブラウザからすぐ遊べます。`,
  path: CATEGORY_INDEX_PATH,
});

export default function CategoryIndexPage() {
  const categories = getVisibleCategories();
  const counts = Object.fromEntries(
    categories.map((category) => [category.key, getCategoryGames(category).length])
  );

  return (
    <PageContainer>
      <Breadcrumbs
        items={[
          { name: "トップ", path: "/" },
          { name: "カテゴリ", path: CATEGORY_INDEX_PATH },
        ]}
      />

      <header className="mb-10 max-w-3xl">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">カテゴリから探す</h1>
        <p className="mt-4 leading-relaxed text-fg">
          遊ぶ人数や遊び方、ゲームのジャンルから、今の気分にぴったりのゲームを探せます。どのゲームも登録不要・無料で、ブラウザからすぐに遊べます。
        </p>
      </header>

      <div className="space-y-10">
        {CATEGORY_GROUP_ORDER.map((group) => {
          const items = categories.filter((category) => category.group === group);
          if (items.length === 0) return null;
          return (
            <section key={group} aria-labelledby={`category-group-${group}`}>
              <h2 id={`category-group-${group}`} className="mb-4 text-xl font-bold">
                {CATEGORY_GROUP_LABEL[group]}
              </h2>
              <CategoryLinks categories={items} counts={counts} />
            </section>
          );
        })}
      </div>

      <JsonLd
        data={itemListJsonLd(
          "カテゴリ一覧",
          categories.map((category) => ({
            name: category.heading,
            path: categoryPath(category.key),
          }))
        )}
      />
    </PageContainer>
  );
}

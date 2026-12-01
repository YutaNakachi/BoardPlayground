import { CategoryLinks } from "@/components/CategoryLinks";
import { HomeSection } from "@/components/home/HomeSection";
import {
  CATEGORY_INDEX_PATH,
  getCategoryGames,
  getVisibleCategories,
} from "@/lib/categories";

/** トップの「人数・遊び方から探す」。人数・遊び方グループのカテゴリへのリンク */
export function HomeExplore() {
  const categories = getVisibleCategories().filter(
    (category) => category.group === "players" || category.group === "style"
  );
  if (categories.length === 0) return null;
  const counts = Object.fromEntries(
    categories.map((category) => [category.key, getCategoryGames(category).length])
  );

  return (
    <HomeSection
      id="home-explore-heading"
      title="人数・遊び方から探す"
      more={{ href: CATEGORY_INDEX_PATH, label: "すべてのカテゴリ" }}
    >
      <CategoryLinks categories={categories} counts={counts} />
    </HomeSection>
  );
}

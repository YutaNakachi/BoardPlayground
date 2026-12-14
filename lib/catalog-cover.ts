export const UNLISTED_CATALOG_COVERS: ReadonlySet<string> = new Set([
  "five-forms",
  "given-four",
  "limited-element",
  "jirai-glico",
  "coin-smuggling",
]);

export function showFullCatalogCover(slug: string): boolean {
  return slug === "hasami-shogi" || slug === "brandubh" || UNLISTED_CATALOG_COVERS.has(slug);
}

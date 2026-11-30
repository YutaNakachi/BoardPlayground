import type { GameRulesSection } from "./game-rules";
import type { FaqEntry } from "./seo";

export function extractGameFaq(sections: readonly GameRulesSection[]): FaqEntry[] {
  const headingIndex = sections.findIndex(
    (section) => section.level === 2 && section.title === "よくある質問",
  );
  if (headingIndex === -1) return [];

  const entries: FaqEntry[] = [];
  for (const section of sections.slice(headingIndex + 1)) {
    if (section.level !== 3) break;
    const answer = section.content.trim();
    if (answer) entries.push({ question: section.title, answer });
  }
  return entries;
}

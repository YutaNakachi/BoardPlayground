import assert from "node:assert/strict";
import { extractGameFaq } from "./game-faq";
import { parseGameRulesMarkdown } from "./game-rules";

const markdown = `# ゲーム

## 手番
### パスできますか？
説明。

## よくある質問
### 何人で遊べますか？
2人で遊べます。

### 回答のない質問？

### 何分かかりますか？
約5分です。

## 補足
### FAQの範囲外
説明。

## 実装
非公開の説明。
`;

assert.deepEqual(extractGameFaq(parseGameRulesMarkdown(markdown, "test").sections), [
  { question: "何人で遊べますか？", answer: "2人で遊べます。" },
  { question: "何分かかりますか？", answer: "約5分です。" },
]);
assert.deepEqual(
  extractGameFaq(parseGameRulesMarkdown("## 補足\n### よくある質問\n本文", "test").sections),
  [],
);

import { parseGameRulesMarkdown } from "./game-rules";

function assert(cond: unknown, message: string) {
  if (!cond) throw new Error(message);
}

const lf = "# タイトル\n\n## 勝利条件\n\n本文\n\n### 補足\n\n細目\n\n## 実装\n\n隠す\n";
const crlf = lf.replace(/\n/g, "\r\n");

for (const [label, md] of [["LF", lf], ["CRLF", crlf]] as const) {
  const doc = parseGameRulesMarkdown(md, "x");
  assert(doc.title === "タイトル", `${label}: title`);
  assert(doc.sections.length === 2, `${label}: 2 sections (実装は非表示)`);
  assert(doc.sections[0].title === "勝利条件" && doc.sections[0].level === 2, `${label}: h2`);
  assert(doc.sections[1].title === "補足" && doc.sections[1].level === 3, `${label}: h3`);
  assert(!doc.sections[0].content.includes("\r"), `${label}: no CR in content`);
}

console.log("game-rules.test.ts: ok");

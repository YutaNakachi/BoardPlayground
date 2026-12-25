import assert from "node:assert/strict";
import { invitePreview } from "./invite-preview";

const titles = { "/play/gomoku": "五目並べ", "/en/play/gomoku": "Gomoku" };
const get = (path: string) => invitePreview(`https://example.com${path}`, titles);

assert.equal(get("/play/gomoku?room=ABC234")?.title, "「五目並べ」の対戦に誘われています");
assert.equal(get("/play/gomoku?watch=ABC234")?.title, "「五目並べ」の対局を観戦できます");
assert.equal(get("/en/play/gomoku?room=ABC234")?.title, "You're invited to play Gomoku");
// 関係のないクエリは共有用の URL に残さない
assert.equal(get("/play/gomoku?room=ABC234&utm=x")?.url, "https://example.com/play/gomoku?room=ABC234");

// 招待でないとき・コードの形でないとき・対応していないゲームは、もとのページのまま
for (const path of ["/play/gomoku", "/play/gomoku?room=", "/play/gomoku?room=%22%3E%3Cx%3E", "/play/klondike?room=ABC234", "/play/constructor?room=ABC234", "/?room=ABC234"]) {
  assert.equal(get(path), null, path);
}

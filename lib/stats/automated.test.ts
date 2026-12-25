import assert from "node:assert/strict";
import { isAutomatedBrowser } from "./automated";

const from = (ua?: string) =>
  isAutomatedBrowser(new Request("https://example.com/", { headers: ua ? { "user-agent": ua } : {} }));

assert.equal(from("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/145.0.0.0 Safari/537.36"), true);

// 普通の利用者は必ず数える
assert.equal(from("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36"), false);
assert.equal(from("Mozilla/5.0 (iPad; CPU OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/145.0.7632.108 Mobile/15E148 Safari/604.1"), false);
assert.equal(from(), false);

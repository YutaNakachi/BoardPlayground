import assert from "node:assert/strict";
import { pageInfo } from "./ga4";

const page = new URL("https://bodopa.com/play/nim?room=ABC123&watch=XYZ789&name=Alice&utm_source=line&utm_medium=social&utm_campaign=new_year#secret");
assert.deepEqual(pageInfo(page, "https://bodopa.com/games/nim?room=ABC123"), {
  page_title: "/play/nim",
  page_location: "https://bodopa.com/play/nim?utm_source=line&utm_medium=social&utm_campaign=new_year",
  page_referrer: "https://bodopa.com/games/nim",
});
assert.equal(pageInfo(page, "https://example.com/private?name=test").page_referrer, "https://example.com");
assert.equal(pageInfo(page, "https://bodopa.com/private/test").page_referrer, "https://bodopa.com/page-not-found");
assert.equal(pageInfo(new URL("https://bodopa.com/en/play/hex?utm_campaign=a%40b.com"), "").page_location,
  "https://bodopa.com/en/play/hex");
assert.equal(pageInfo(page, "https://[").page_referrer, "");

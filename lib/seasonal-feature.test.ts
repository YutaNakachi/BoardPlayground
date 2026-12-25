import assert from "node:assert/strict";
import { SITE_ANNOUNCEMENTS } from "@/content/site-announcements";
import { getArticleBySlug } from "./articles";
import { getSeasonalFeature } from "./seasonal-feature";

const feature = getSeasonalFeature("2027-01-12");
assert.ok(feature && getArticleBySlug(feature.href.replace("/articles/", "")));
assert.equal(getSeasonalFeature("2026-12-16"), null);
assert.equal(getSeasonalFeature("2027-01-13"), null);
assert.equal(SITE_ANNOUNCEMENTS.find((item) => item.href === feature.href)?.endsAt, feature.endsAt);

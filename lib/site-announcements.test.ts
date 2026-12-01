import { SITE_ANNOUNCEMENTS } from "../content/site-announcements";
import {
  getPublishedAnnouncements,
  isExternalHref,
  newsItemPath,
} from "./site-announcements";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const all = getPublishedAnnouncements(new Date("2100-01-01T00:00:00Z"));
assert(all.length === SITE_ANNOUNCEMENTS.length, "all started announcements are listed");
for (let i = 1; i < all.length; i++) {
  assert(
    (all[i - 1].startsAt ?? "") >= (all[i].startsAt ?? ""),
    "published announcements are newest first",
  );
}

const ids = new Set(SITE_ANNOUNCEMENTS.map((item) => item.id));
assert(ids.size === SITE_ANNOUNCEMENTS.length, "announcement ids are unique (used as #anchor)");
for (const item of SITE_ANNOUNCEMENTS) {
  assert(/^[a-z0-9-]+$/.test(item.id), `announcement id is anchor-safe: ${item.id}`);
}

const before = getPublishedAnnouncements(new Date("2000-01-01T00:00:00Z"));
assert(
  before.every((item) => !item.startsAt),
  "announcements before startsAt are hidden",
);

assert(newsItemPath({ id: "abc" }) === "/news#abc", "news anchor path");
assert(isExternalHref("https://note.com/x"), "external href");
assert(!isExternalHref("/play/reversi"), "internal href");

console.log("site-announcements.test.ts: ok");

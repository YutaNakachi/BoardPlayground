import {
  SITE_ANNOUNCEMENTS,
  type SiteAnnouncement,
} from "@/content/site-announcements";
import { SITE_NEWS_PATH } from "@/lib/site";

/** お知らせ一覧ページのパス。各お知らせは `#${id}` で直接開ける */
export const NEWS_PATH = SITE_NEWS_PATH;

/** 帯のローテに載せる最大件数 */
export const MAX_HOME_ANNOUNCEMENTS = 3;

/** 日付比較は JST の暦日（YYYY-MM-DD） */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toJstDateString(date: Date): string {
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(jst.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 日本時間の日付（YYYY-MM-DD）を、掲載判定に渡す Date にする */
export function jstDateToDate(date: string): Date {
  return new Date(`${date}T00:00:00+09:00`);
}

function isWithinRange(
  item: SiteAnnouncement,
  todayJst: string,
): boolean {
  if (item.startsAt && todayJst < item.startsAt) return false;
  if (item.endsAt && todayJst > item.endsAt) return false;
  return true;
}

function sortKey(item: SiteAnnouncement): string {
  return item.startsAt ?? "0000-01-01";
}

export function formatAnnouncementLine(item: SiteAnnouncement): string {
  const text = item.body.trim();
  if (item.title?.trim()) {
    return `【${item.title.trim()}】${text}`;
  }
  return text;
}

/** 帯左に出す掲載日（startsAt）。未設定なら null */
export function formatAnnouncementDisplayDate(
  item: SiteAnnouncement,
): string | null {
  if (!item.startsAt) return null;
  const [y, m, d] = item.startsAt.split("-");
  if (!y || !m || !d) return item.startsAt;
  return `${y}/${m}/${d}`;
}

export function getActiveAnnouncements(
  now: Date = new Date(),
): SiteAnnouncement[] {
  const todayJst = toJstDateString(now);
  return SITE_ANNOUNCEMENTS.filter((item) => isWithinRange(item, todayJst))
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)))
    .slice(0, MAX_HOME_ANNOUNCEMENTS);
}

/** お知らせ一覧の個別リンク（`/news#id`） */
export function newsItemPath(item: Pick<SiteAnnouncement, "id">): string {
  return `${NEWS_PATH}#${item.id}`;
}

/** 外部サイトへのリンクか（新しいタブで開く） */
export function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

/** お知らせ一覧で関連ページへ進むリンクの文言。`linkLabel` があればそれを使う */
export function announcementLinkLabel(item: SiteAnnouncement): string | null {
  if (!item.href) return null;
  if (item.linkLabel?.trim()) return item.linkLabel.trim();
  if (isExternalHref(item.href)) return "外部サイトで見る";
  if (item.href.startsWith("/play/")) return "遊んでみる";
  return "詳しく見る";
}

/**
 * お知らせ一覧に載せる項目。掲載開始済みのものを新しい順に返す（帯の掲載終了後も残す）。
 */
export function getPublishedAnnouncements(
  now: Date = new Date(),
): SiteAnnouncement[] {
  const todayJst = toJstDateString(now);
  return SITE_ANNOUNCEMENTS.filter(
    (item) => !item.startsAt || item.startsAt <= todayJst,
  ).sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
}

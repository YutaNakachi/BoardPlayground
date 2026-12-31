import { isProductionSite } from "./site-env";
import type { PlayMode } from "./online/types";
import type { CpuDifficulty } from "./play/cpu/types";

export const measurementId = "G-BD0BHEVW5V";
export const consentKey = "bodopa:analytics:v1";
export function productionAnalytics() {
  return isProductionSite() && location.hostname === "bodopa.com" && !navigator.webdriver;
}

// 任意のクエリ（部屋コード・観戦リンクなど）やフラグメントを渡さない。
function publicPath(url: URL) {
  return /^\/(?:en\/)?(?:(?:play|games|articles|category)\/[a-z0-9-]+|en|articles|category|ranking|guide|help|terms|privacy|contact|about|news)?$/.test(url.pathname)
    ? url.pathname : "/page-not-found";
}
export function pageInfo(url: URL, referrer: string) {
  const path = publicPath(url);
  const page = new URL(path, "https://bodopa.com");
  for (const key of ["utm_source", "utm_medium", "utm_campaign"]) {
    const value = url.searchParams.get(key);
    if (value && /^[a-z0-9_-]{1,64}$/i.test(value)) page.searchParams.set(key, value);
  }
  let source = "";
  if (/^https?:\/\//.test(referrer)) {
    try {
      const from = new URL(referrer);
      source = from.origin === page.origin ? from.origin + publicPath(from) : from.origin;
    } catch { /* 不正な参照元は送らない */ }
  }
  return { page_location: page.href, page_referrer: source, page_title: path };
}

const disableKey = `ga-disable-${measurementId}` as const;
type TagWindow = Window & { dataLayer?: IArguments[]; [disableKey]?: boolean };
let enabled = false;
let previous = "";
let entry = "";
let match: { game_slug: string; play_mode: PlayMode; cpu_difficulty?: CpuDifficulty } | undefined;
let lastFinished = "";

function tag(...args: unknown[]) {
  const w = window as TagWindow;
  // gtag.js expects the arguments object, not an array.
  if (args.length) (w.dataLayer ??= []).push(arguments);
}

export function disableAnalytics() {
  enabled = false;
  (window as TagWindow)[disableKey] = true;
  for (const name of ["_ga", "_ga_" + measurementId.slice(2)]) {
    document.cookie = name + "=; Max-Age=0; Path=/; Domain=bodopa.com";
    document.cookie = name + "=; Max-Age=0; Path=/";
  }
  previous = entry = lastFinished = "";
  match = undefined;
}

export function trackPage() {
  if (!productionAnalytics()) return;
  const info = pageInfo(new URL(location.href), previous || document.referrer);
  if (info.page_location === previous) return;
  if (!enabled) {
    enabled = true;
    (window as TagWindow)[disableKey] = false;
    tag("consent", "default", { analytics_storage: "granted", ad_storage: "denied",
      ad_user_data: "denied", ad_personalization: "denied" });
    // js の時点で自動送信される初回閲覧にも、クエリを除いた URL を適用する。
    const settings = { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false };
    tag("set", { ...settings, ...info });
    tag("js", new Date());
    tag("config", measurementId, settings);
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "origin";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
    document.head.append(script);
  }
  tag("set", info);
  tag("event", "page_view", info);
  entry = info.page_referrer;
  previous = info.page_location;
  match = undefined;
  lastFinished = "";
}

export function inviteEvent(
  name: "invite_blocked" | "room_join_rejected" | "invite_watch" | "invite_create",
  game_slug: string,
  reason: import("./online/join-availability").JoinBlock
) {
  if (enabled) tag("event", name, { game_slug, reason });
}

// 案内から進んだときだけ、観戦接続・部屋作成の成功を一度記録する。
export function inviteSuccess(action: "watch" | "create", gameSlug: string) {
  const marker = "#invite-" + action + "-";
  if (!location.hash.startsWith(marker)) return;
  const reason = location.hash.slice(marker.length);
  if (reason !== "playing" && reason !== "full" && reason !== "finished") return;
  try {
    history.replaceState(history.state, "", location.pathname + location.search);
  } catch {
    // 履歴を操作できないアプリ内ブラウザでも対局を続ける。
  }
  inviteEvent(action === "watch" ? "invite_watch" : "invite_create", gameSlug, reason);
}

export function roomEvent(name: "room_create" | "room_join" | "room_resume" | "room_resume_failed" | "room_disconnect" | "room_reconnect", game_slug: string) {
  if (enabled) tag("event", name, { game_slug });
}

export function gameStart(game_slug: string, play_mode: PlayMode, difficulty?: CpuDifficulty) {
  if (!enabled) return;
  match = { game_slug, play_mode, ...(play_mode === "cpu" && difficulty ? { cpu_difficulty: difficulty } : {}) };
  const from = entry.startsWith(location.origin + "/") ? new URL(entry).pathname : "";
  const source = from.startsWith("/articles/") ? "article" : /^\/(en\/)?games\//.test(from) ? "rules" : "other";
  tag("event", "game_start", { ...match, entry_type: source });
  if (lastFinished === game_slug) tag("event", "game_replay", match);
  lastFinished = "";
}

export function gameEnd(slug: string) {
  if (!enabled || match?.game_slug !== slug) return;
  tag("event", "game_end", match);
  lastFinished = slug;
  match = undefined;
}

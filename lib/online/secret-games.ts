export const ONLINE_SECRET_GAME_SLUGS = ["monk-memory", "number-read", "king-and-spy", "jirai-glico", "limited-element", "three-fields", "declare-race"] as const;

export type OnlineSecretGameSlug = (typeof ONLINE_SECRET_GAME_SLUGS)[number];

export function isOnlineSecretGame(slug: string): slug is OnlineSecretGameSlug {
  return (ONLINE_SECRET_GAME_SLUGS as readonly string[]).includes(slug);
}

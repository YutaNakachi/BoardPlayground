export type SiteAnnouncement = {
  id: string;
  body: string;
  title?: string;
  href?: string;
  linkLabel?: string;
  /** 掲載開始日 YYYY-MM-DD（含む）。未指定なら常時 */
  startsAt?: string;
  /** 掲載終了日 YYYY-MM-DD（含む）。未指定なら無期限 */
  endsAt?: string;
};

/**
 * ホーム画面上部のお知らせ帯に出す項目。
 * 同時にローテ候補になるのは最大3件（lib/site-announcements.ts）。
 *
 * 例:
 * {
 *   id: "example",
 *   title: "新ゲーム",
 *   body: "リバーシをブラウザで遊べます",
 *   href: "/play/reversi",
 *   startsAt: "2026-10-01",
 *   endsAt: "2026-12-31",
 * }
 */
export const SITE_ANNOUNCEMENTS: SiteAnnouncement[] = [
  {
    id: "new-game-hasami-shogi",
    body: "【新作】『はさみ将棋』リリース！相手の駒をはさんで取る9×9の対戦ゲーム。",
    href: "/games/hasami-shogi",
    startsAt: "2026-12-01",
  },
  {
    id: "official-note",
    body: "ボドパッ！の公式noteを開設しました",
    href: "https://note.com/bodopa",
    startsAt: "2026-09-29",
  },
  {
    id: "new-game-dejarik",
    body: "【新作】『ホロチェス』リリース！STAR WARSに登場したあのホログラムチェスを再現！",
    href: "/play/dejarik",
    startsAt: "2026-10-15",
  },
  {
    id: "new-game-overheat-chicken",
    body:
      "【新作】『オーバーヒート・チキンレース』リリース！『ジョジョの奇妙な冒険』第3部の表面張力ギャンブルをモチーフにした心理戦",
    href: "/play/overheat-chicken",
    startsAt: "2026-10-22",
  },
  {
    id: "new-game-king-and-spy",
    body:
      "【新作】『キング＆スパイ』リリース！『賭博黙示録カイジ』のEカードをモチーフにしたキング・スパイ・市民の心理戦（オンライン対戦は2人）",
    href: "/play/king-and-spy",
    startsAt: "2026-10-23",
  },
  {
    id: "new-game-brandubh",
    body: "【新作】『タフル』リリース！王の脱出をめぐる、役割の異なる7×7の対戦ゲーム。",
    href: "/games/brandubh",
    startsAt: "2026-12-01",
  },
];

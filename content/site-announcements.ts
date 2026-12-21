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
    id: "feature-new-year-family-games",
    body:
      "【特集】年末年始・お正月に家族で遊べる無料ボードゲーム。スマホ1台を回して、大人数でも、子どもとでも、離れた家族とオンラインでも。",
    href: "/articles/new-year-family-games",
    startsAt: "2026-12-17",
    endsAt: "2027-01-12",
  },
  {
    id: "new-game-three-fields",
    body:
      "【新作】『三つ場取り』リリース！同じ1〜9の札を3つの場に伏せて置き、合計で2つの場を取れば勝ち。どこを捨ててどこで勝つか、読み合いの2人用心理戦（CPU対戦あり）",
    href: "/games/three-fields",
    startsAt: "2026-12-21",
  },
  {
    id: "new-game-declare-race",
    body:
      "【新作】『宣言すごろく』リリース！カードを伏せて「◯マス進む」と宣言。うそでもOK、相手は信じるか疑うか。読み合いで進む2人用すごろく（CPU対戦あり）",
    href: "/games/declare-race",
    startsAt: "2026-12-18",
  },
  {
    id: "new-game-coin-smuggling",
    body:
      "【新作】『コイン密輸戦』リリース！運び屋はカバンに何枚隠すか、検査官は通すか調べるか。交代しながら読み合う2人用の心理戦（CPU対戦あり）",
    href: "/games/coin-smuggling",
    startsAt: "2026-12-15",
  },
  {
    id: "new-game-jirai-glico",
    body:
      "【新作】『地雷グリコ』リリース！青崎有吾の小説『地雷グリコ』の、地雷を伏せて石段を上るじゃんけん勝負（オンライン対戦は2人）",
    href: "/games/jirai-glico",
    startsAt: "2026-12-02",
  },
  {
    id: "new-game-limited-element",
    body:
      "【新作】『限定ジャンケン』リリース！『賭博黙示録カイジ』の限定ジャンケンをもとにしたカード勝負（オンライン対戦は2人）",
    href: "/games/limited-element",
    startsAt: "2026-12-02",
  },
  {
    id: "new-game-given-four",
    body:
      "【新作】『シェア四目』リリース！相手が選んだ駒を置き、性質のそろった4つを並べる対戦ゲーム。",
    href: "/games/given-four",
    startsAt: "2026-12-02",
  },
  {
    id: "new-game-five-forms",
    body:
      "【新作】『五路の型札』リリース！型札のとおりに駒を動かし、相手の師範を狙う5×5の対戦ゲーム。",
    href: "/games/five-forms",
    startsAt: "2026-12-02",
  },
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

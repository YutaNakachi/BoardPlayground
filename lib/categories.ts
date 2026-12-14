import {
  getAllGames,
  matchesPlayerBucket,
  type GameMeta,
  type GameOrigin,
  type GameTag,
} from "@/lib/games";
import { isOnlineGame } from "@/lib/online/types";

/** カテゴリ一覧ページでの見出しグループ */
export type CategoryGroup = "players" | "style" | "origin" | "tag";

export const CATEGORY_GROUP_LABEL: Record<CategoryGroup, string> = {
  players: "人数で探す",
  style: "遊び方で探す",
  origin: "系統で探す",
  tag: "ジャンルで探す",
};

export const CATEGORY_GROUP_ORDER: readonly CategoryGroup[] = [
  "players",
  "style",
  "origin",
  "tag",
];

export type CategoryDef = {
  /** URL `/category/{key}` */
  key: string;
  group: CategoryGroup;
  /** チップ・パンくずなど短い表示名 */
  label: string;
  /** h1・ページタイトル */
  heading: string;
  /** meta description */
  description: string;
  /** ページ冒頭の紹介文（段落ごと） */
  intro: readonly string[];
  match: (game: GameMeta) => boolean;
};

const ORIGIN_CATEGORY_KEY: Partial<Record<GameOrigin, string>> = {
  classic: "classic",
  original: "original",
  fiction: "fiction",
};

const TAG_CATEGORY_KEY: Record<GameTag, string> = {
  ボード: "board",
  カード: "card",
  コマ取り: "capture",
  そろえる: "line-up",
  あつめる: "collect",
  すごろく: "race",
  心理戦: "mind-game",
  運要素: "luck",
};

const TAG_INTRO: Record<GameTag, { heading: string; intro: string }> = {
  ボード: {
    heading: "ボードゲーム（盤上ゲーム）",
    intro:
      "マス目や盤の上で石や駒を動かして競う、盤上ゲームを集めました。先を読む楽しさが味わえる定番から、ボドパッ！オリジナルの新しいルールまでそろっています。",
  },
  カード: {
    heading: "カードゲーム",
    intro:
      "カードを引いたり出したりして遊ぶゲームです。手札のやりくりや、相手の手を読むかけひきが楽しめます。",
  },
  コマ取り: {
    heading: "コマを取り合うゲーム",
    intro:
      "相手のコマや石を取ったり、裏返したりしながら有利を広げていくゲームです。一手で形勢がひっくり返る緊張感が魅力です。",
  },
  そろえる: {
    heading: "並べてそろえるゲーム",
    intro:
      "自分の石や駒を縦・横・斜めに並べたり、形をそろえたりして勝つゲームです。ルールがシンプルで、はじめての人とも遊びやすいジャンルです。",
  },
  あつめる: {
    heading: "あつめて得点するゲーム",
    intro:
      "石やマス、ポイントを多く集めた人が勝つゲームです。目先の得点と次の一手のバランスを考えるのがポイントです。",
  },
  すごろく: {
    heading: "すごろく系ゲーム",
    intro:
      "サイコロを振ってコマを進め、ゴールを目指すゲームです。運とちょっとした作戦で、年齢を問わず盛り上がれます。",
  },
  心理戦: {
    heading: "頭脳戦・心理戦ゲーム特集",
    intro:
      "漫画や小説で見たような頭脳戦を、今度は自分の手で。友だちと2人で読み合うもよし、1人でCPUに挑むもよし。気になる駆け引きを選んでみよう。",
  },
  運要素: {
    heading: "運も味方につけるゲーム",
    intro:
      "サイコロやカードの引きなど、運の要素があるゲームです。実力差があっても逆転が起きやすく、気軽に楽しめます。",
  },
};

const COMMON_FOOTER =
  "どのゲームも登録不要・インストール不要・無料で、スマホやパソコンのブラウザからすぐに遊べます。";

const SOLITAIRE_GAME_SLUGS = new Set(["klondike", "spider", "mahjong-solitaire"]);

export function isSolitaireGame(slug: string): boolean {
  return SOLITAIRE_GAME_SLUGS.has(slug);
}

const BASE_CATEGORIES: readonly CategoryDef[] = [
  {
    key: "two-player",
    group: "players",
    label: "2人で遊べる",
    heading: "2人で遊べるボードゲーム",
    description:
      "2人で遊べる無料のボードゲーム・テーブルゲーム一覧。リバーシや五目並べなどの定番から、オリジナルゲームまで。1台の画面で交代して遊べるほか、オンライン対戦やCPU対戦に対応したゲームもあります。",
    intro: [
      "2人で向かい合って遊べるボードゲームを集めました。リバーシ・五目並べ・マンカラのような定番から、ボドパッ！オリジナルのゲームまで、1台のスマホやパソコンを交代で使って対戦できます。",
      `離れた友だちとはオンライン対戦、相手がいないときはCPU対戦に対応したゲームもあります。${COMMON_FOOTER}`,
    ],
    match: (game) => matchesPlayerBucket(game, "two"),
  },
  {
    key: "solo",
    group: "players",
    label: "1人で遊べる",
    heading: "1人で遊べるゲーム",
    description:
      "クロンダイク、スパイダー、麻雀ソリティアなどの1人用パズルや、CPU対戦ができるボードゲームを探せます。ブラウザで無料で遊べます。",
    intro: [
      "トランプを並べるソリティアや、同じ牌を取る麻雀ソリティアなど、1人で遊べるゲームを集めました。登録不要で、スマホやパソコンのブラウザから無料で遊べます。",
    ],
    match: (game) => matchesPlayerBucket(game, "solo"),
  },
  {
    key: "party",
    group: "players",
    label: "3人以上で遊べる",
    heading: "3人以上で遊べるボードゲーム",
    description:
      "3〜4人で遊べる無料のボードゲーム一覧。家族や友だちとの集まりで、1台の画面を回して遊べます。",
    intro: [
      "3人以上で遊べるボードゲームを集めました。家族や友だちが集まったときに、1台のスマホやパソコンを回しながらみんなで遊べます。",
      `オンライン対戦に対応したゲームなら、離れた場所にいる仲間とも一緒に遊べます。${COMMON_FOOTER}`,
    ],
    match: (game) => matchesPlayerBucket(game, "threePlus"),
  },
  {
    key: "cpu",
    group: "style",
    label: "CPUと対戦できる",
    heading: "CPUと対戦できるボードゲーム",
    description:
      "コンピューター（CPU）と対戦できる無料のボードゲーム一覧。相手がいなくても、1人でいつでも対戦を楽しめます。",
    intro: [
      "コンピューター（CPU）を相手に対戦できるゲームを集めました。対戦相手がいないときや、ルールを覚えたいときの練習にぴったりです。",
      COMMON_FOOTER,
    ],
    match: (game) => game.cpu,
  },
  {
    key: "online",
    group: "style",
    label: "友だちとオンライン対戦",
    heading: "友だちとオンライン対戦できるボードゲーム",
    description:
      "友だちとオンライン対戦できる無料のボードゲーム一覧。部屋を作ってコードを伝えるだけで、離れていても一緒に遊べます。登録不要。",
    intro: [
      "離れた場所にいる友だちと、オンラインで対戦できるゲームを集めました。プレイ画面で部屋を作り、表示されたコードを相手に伝えるだけで遊び始められます。",
      "アカウント登録やアプリのインストールは不要です。ブラウザだけで、スマホ同士・パソコン同士でも対戦できます。",
    ],
    match: (game) => isOnlineGame(game.slug),
  },
  {
    key: "quick",
    group: "style",
    label: "10分以内で遊べる",
    heading: "5〜10分でサクッと遊べるゲーム",
    description:
      "1プレイ10分以内で遊べる短時間の無料ボードゲーム一覧。休憩時間やすき間時間に、ブラウザですぐ遊べます。",
    intro: [
      "1プレイがおよそ5〜10分以内で終わる、短時間で遊べるゲームを集めました。休み時間や待ち時間にもう一勝負、という遊び方にぴったりです。",
      COMMON_FOOTER,
    ],
    match: (game) => game.durationMinutes <= 10,
  },
  {
    key: "classic",
    group: "origin",
    label: "定番クラシック",
    heading: "定番クラシックゲーム",
    description:
      "昔から世界中で遊ばれてきた定番のボードゲーム一覧。リバーシ・五目並べ・マンカラ・チェッカーなどを無料でブラウザで遊べます。",
    intro: [
      "リバーシ、五目並べ、マンカラ、チェッカーなど、昔から世界中で親しまれてきた定番のボードゲームを集めました。ルールを知っている人も多く、だれとでもすぐに遊べます。",
      `各ゲームのページでは、ルールと遊び方をわかりやすくまとめています。${COMMON_FOOTER}`,
    ],
    match: (game) => game.origin === "classic",
  },
  {
    key: "original",
    group: "origin",
    label: "オリジナル",
    heading: "ボドパッ！オリジナルゲーム",
    description:
      "ボドパッ！でしか遊べないオリジナルルールのボードゲーム一覧。新しいかけひきを、無料でブラウザから楽しめます。",
    intro: [
      "ボドパッ！で独自に考えた、ここでしか遊べないオリジナルのボードゲームです。短時間で終わるのに、毎回ちがう展開になるルールを目指しています。",
      COMMON_FOOTER,
    ],
    match: (game) => game.origin === "original",
  },
  {
    key: "fiction",
    group: "origin",
    label: "フィクション",
    heading: "物語の中のゲームを遊ぶ（フィクション）",
    description:
      "漫画・アニメなどの物語に登場するゲームを、実際に遊べるようにしたボドパッ！版の一覧。足りないルールはサイト独自に補っています。",
    intro: [
      "漫画やアニメなどの物語の中に登場するゲームを、実際に遊べるようにしたボドパッ！版です。作中で描かれていないルールは、遊びやすいようにボドパッ！で補っています。",
      COMMON_FOOTER,
    ],
    match: (game) => game.origin === "fiction",
  },
];

const TAG_CATEGORIES: readonly CategoryDef[] = (
  Object.keys(TAG_CATEGORY_KEY) as GameTag[]
).map((tag) => ({
  key: TAG_CATEGORY_KEY[tag],
  group: "tag" as const,
  label: tag,
  heading: TAG_INTRO[tag].heading,
  description: tag === "心理戦"
    ? "地雷グリコ、坊主宣言、キング＆スパイなど、2人で遊べる頭脳戦・心理戦ゲームを特集。相手の手を読む場面から選んで、登録不要の無料ブラウザゲームで対戦。CPU対戦やオンライン対戦に対応したゲームも紹介します。"
    : `${TAG_INTRO[tag].heading}の無料ゲーム一覧。${TAG_INTRO[tag].intro}`,
  intro: [TAG_INTRO[tag].intro, COMMON_FOOTER],
  match: (game: GameMeta) => game.tags.includes(tag),
}));

const ALL_CATEGORIES: readonly CategoryDef[] = [...BASE_CATEGORIES, ...TAG_CATEGORIES];

export const CATEGORY_INDEX_PATH = "/category";

export function categoryPath(key: string): string {
  return `${CATEGORY_INDEX_PATH}/${key}`;
}

export const SOLO_CATEGORY_PATH = categoryPath("solo");
export const MIND_GAME_PATH = categoryPath(TAG_CATEGORY_KEY.心理戦);

/** 定義済みカテゴリ全件（該当ゲーム0件も含む） */
export function getAllCategoryDefs(): readonly CategoryDef[] {
  return ALL_CATEGORIES;
}

export function getCategoryGames(
  category: CategoryDef,
  games: readonly GameMeta[] = getAllGames()
): GameMeta[] {
  return games.filter((game) => category.match(game));
}

/** 掲載ゲームが1件以上あるカテゴリ（ページを生成する対象） */
export function getVisibleCategories(
  games: readonly GameMeta[] = getAllGames()
): CategoryDef[] {
  return ALL_CATEGORIES.filter((category) => games.some((game) => category.match(game)));
}

export function getCategoryByKey(key: string): CategoryDef | undefined {
  return ALL_CATEGORIES.find((category) => category.key === key);
}

export function getOriginCategory(origin: GameOrigin): CategoryDef | undefined {
  const key = ORIGIN_CATEGORY_KEY[origin];
  return key ? getCategoryByKey(key) : undefined;
}

export function getTagCategory(tag: GameTag): CategoryDef | undefined {
  return getCategoryByKey(TAG_CATEGORY_KEY[tag]);
}

/**
 * 似ているゲーム（掲載済みのみ）。
 * 共通タグ ×2、同じ系統 +1、人数が重なる +1 でスコアを付け、上位を返す。
 */
export function getRelatedGames(
  game: GameMeta,
  limit = 4,
  games: readonly GameMeta[] = getAllGames()
): GameMeta[] {
  return games
    .filter((other) => other.slug !== game.slug && other.listed)
    .map((other) => {
      const sharedTags = other.tags.filter((tag) => game.tags.includes(tag)).length;
      const sameOrigin = other.origin === game.origin ? 1 : 0;
      const playersOverlap =
        other.playersMin <= game.playersMax && other.playersMax >= game.playersMin ? 1 : 0;
      return { other, score: sharedTags * 2 + sameOrigin + playersOverlap };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.other);
}

import type { GameMeta } from "@/lib/games";
import { isOnlineGame } from "@/lib/online/types";

/**
 * 検索用の別名（一般名称のみ）。
 * 商標・商品名・作品名は入れない。正確か自信がないものは入れない（空配列のまま）。
 * `lib/games.ts` にはフィールドを増やさず、ここで slug → 別名を持つ。
 */
const GAME_ALIASES: Record<string, readonly string[]> = {
  "tic-tac-toe": ["まるばつゲーム", "○×ゲーム", "ティック・タック・トー"],
  "gravity-four": ["四目並べ"],
  mancala: ["マンカラ", "カラハ"],
  "nine-mens-morris": ["モリス", "ミューレ"],
  checkers: ["ドラフツ"],
  "fox-hounds": ["キツネと猟犬"],
  brandubh: ["ブランドゥブ"],
  "mini-shogi": ["五五将棋", "ミニ将棋"],
  "slide-puzzle": ["15パズル", "スライディングパズル"],
  klondike: ["ソリティア"],
  spider: ["スパイダーソリティア"],
  "hasami-shogi": ["ハサミ将棋"],
  "mahjong-solitaire": ["牌合わせ"],
};

const GAME_RULES_QUICK_EXPLANATIONS: Readonly<Partial<Record<string, string>>> = {
  gomoku:
    "13×13の盤に石を交互に置き、縦・横・斜めに先に5つ以上並べた方の勝ちです。禁じ手はありません。",
  hex:
    "六角形のマスに交互に石を置き、赤は上と下、青は左と右の辺を自分の石で先につなげば勝ちです。",
  nim:
    "1手で山を1つ選び、石を1個以上取ります。たとえば5個の山なら、1〜5個取れます。最後の石を取った方の勝ちです。",
  "tic-tac-toe":
    "2人で3×3のマスに○と×を交互に置き、縦・横・斜めに先に3つ並べた方の勝ちです。",
  "fox-hounds":
    "猟犬は3匹でウサギを囲んで動けなくすれば勝ち。ウサギは猟犬をかわして左端の列に着けば勝ちです。",
  "dots-and-boxes":
    "隣り合う点を結んで箱を作ります。箱を完成させたら得点してもう一手。最後に箱が多い方の勝ちです。",
  "jirai-glico":
    "全46段の階段で同時にじゃんけんし、勝った側だけがグーなら3段、チョキ・パーなら6段進みます。開始前に伏せた相手の地雷の段に止まると10段下がり、先に46段に着いた方の勝ちです。",
  checkers:
    "ドラフツとも呼ばれる、8×8の盤で遊ぶ2人用のボードゲームです。12個ずつの駒を黒マスだけで斜めに進め、相手の駒を飛び越えて取ります。奥の段に着くとキングになり、相手の駒をすべて取るか動けなくすれば勝ちです。",
  klondike:
    "トランプ1組で遊ぶ定番のソリティアです。7列の場札を赤と黒が交互になるよう大きい順に重ね、4つの組札にマークごとにAからKまで集めればクリア。山札は1枚ずつめくります。",
  spider:
    "トランプで遊ぶソリティアの1つで、このサイト版はスペード1種類だけで遊ぶ入門向けです。10列の場でKからAまで13枚を降順に並べるとその列が取り除かれ、8組すべて取り除けばクリア。山札は各列に1枚ずつまとめて配ります。",
  "hasami-shogi":
    "9×9の盤で9枚ずつの駒を縦横に動かし、相手の駒を両側からはさんで取る2人用の伝統ゲームです。取った駒が相手より5枚以上多くなれば勝ち。将棋の駒の動きを覚えていなくても遊べます。",
  "mahjong-solitaire":
    "積み重なった麻雀牌から、同じ絵柄の牌を2枚ずつ選んで取り除く1人用の牌合わせパズルです。上に牌が乗っておらず、左右どちらかが空いている牌だけ取れます。36枚すべてを取り除けばクリア。麻雀のルールを知らなくても遊べます。",
  reversi:
    "8×8の盤に黒と白の石を交互に置き、相手の石を縦・横・斜めにはさんで自分の色に裏返します。置ける場所がなければパス。最後に盤上の石が多い方の勝ちです。",
};

/** タイトルで、ゲーム名に検索でよく使われる呼び名を添える */
const TITLE_NAMES: Readonly<Partial<Record<string, string>>> = {
  nim: "石取りゲーム「ニム」",
  klondike: "クロンダイク（ソリティア）",
  "jirai-glico": "地雷グリコ（階段じゃんけん）",
  checkers: "チェッカー（ドラフツ）",
  spider: "スパイダーソリティア",
  "mahjong-solitaire": "麻雀ソリティア（牌合わせパズル）",
};

function titleName(game: GameMeta): string {
  return TITLE_NAMES[game.slug] ?? game.title;
}

const PLAY_PAGES_WITH_MATCH_DETAILS = new Set([
  "gomoku",
  "hex",
  "nim",
  "jirai-glico",
  "checkers",
  "hasami-shogi",
  "reversi",
]);

/** 1人用ゲームのプレイページ用（タイトルの後半と description） */
const SOLO_PLAY_PAGES: Readonly<
  Partial<Record<string, { titleSuffix: string; description: (game: GameMeta) => string }>>
> = {
  klondike: {
    titleSuffix: "登録不要のトランプゲーム",
    description: (game) =>
      `定番のソリティア、クロンダイクをブラウザで無料プレイ。登録不要でスマホでも遊べます。山札は1枚ずつめくり、1手戻すや自動で仕上げる機能つき。1回約${game.durationMinutes}分です。`,
  },
  spider: {
    titleSuffix: "登録不要のトランプゲーム",
    description: (game) =>
      `スペード1種類で遊べるスパイダーソリティアをブラウザで無料プレイ。登録不要でスマホでも遊べます。1手戻す機能つきで、山札の配布も取り消せます。1回約${game.durationMinutes}分です。`,
  },
  "mahjong-solitaire": {
    titleSuffix: "登録不要のパズルゲーム",
    description: (game) =>
      `積まれた麻雀牌から同じ絵柄のペアを取っていく牌合わせパズルを、ブラウザで無料プレイ。登録不要でスマホでも遊べます。必ず全部取れる配牌だけを使います。1回約${game.durationMinutes}分です。`,
  },
};

export function getGameAliases(slug: string): readonly string[] {
  return GAME_ALIASES[slug] ?? [];
}

export type GamePlayModes = {
  online: boolean;
  cpu: boolean;
  solo: boolean;
};

export function getGamePlayModes(game: GameMeta): GamePlayModes {
  return {
    online: isOnlineGame(game.slug),
    cpu: game.cpu,
    solo: game.playersMax === 1,
  };
}

/** 例: 「五目並べのルールと遊び方｜無料でオンライン対戦・CPU対戦」 */
export function buildGameRulesTitle(game: GameMeta): string {
  const modes = getGamePlayModes(game);
  const labels = [
    modes.online ? "オンライン対戦" : null,
    modes.cpu ? "CPU対戦" : null,
  ].filter((label): label is string => label != null);
  const suffix =
    labels.length > 0
      ? `無料で${labels.join("・")}`
      : modes.solo
        ? "無料ブラウザゲーム"
        : "無料でブラウザ対戦";
  return `${titleName(game)}のルールと遊び方｜${suffix}`;
}

function formatPlayers(game: GameMeta): string {
  return `${game.players}人`;
}

/** 遊べる形式の一文（例: 「オンライン対戦・CPU対戦・同じ画面での対戦に対応。」） */
function describeModes(game: GameMeta): string {
  const modes = getGamePlayModes(game);
  if (modes.solo) return "1人でじっくり遊べます。";
  const labels = [
    modes.online ? "オンライン対戦" : null,
    modes.cpu ? "CPU対戦" : null,
    "同じ画面での対戦",
  ].filter((label): label is string => label != null);
  return `${labels.join("・")}に対応。`;
}

export function getGameRulesIntro(game: GameMeta): string | undefined {
  const explanation = GAME_RULES_QUICK_EXPLANATIONS[game.slug];
  if (!explanation) return undefined;
  return `${explanation}登録不要で、ブラウザから無料で遊べます。${describeModes(game)}`;
}

/** ルールページの meta description */
export function buildGameRulesDescription(game: GameMeta): string {
  const intro = getGameRulesIntro(game);
  if (intro) return `${game.title}のルールと遊び方。${intro}`;
  const aliases = getGameAliases(game.slug);
  const aliasText = aliases.length > 0 ? `（別名: ${aliases.join("、")}）` : "";
  return `${game.title}${aliasText}のルールと遊び方。${game.description}${formatPlayers(game)}・約${game.durationMinutes}分。${describeModes(game)}登録不要・無料でブラウザからすぐ遊べます。`;
}

export function buildGamePlayTitle(game: GameMeta): string {
  if (PLAY_PAGES_WITH_MATCH_DETAILS.has(game.slug)) {
    return `${game.title}を無料で遊ぶ｜CPU対戦・オンライン対戦`;
  }
  const solo = SOLO_PLAY_PAGES[game.slug];
  if (solo) return `${titleName(game)}を無料で遊ぶ｜${solo.titleSuffix}`;
  return `${game.title}を無料でプレイ（ブラウザ版）`;
}

/** プレイページの meta description */
export function buildGamePlayDescription(game: GameMeta): string {
  if (PLAY_PAGES_WITH_MATCH_DETAILS.has(game.slug)) {
    return `${game.title}をブラウザで無料プレイ。1人ならCPU対戦、友だちとは同じ画面やオンラインで対戦できます。登録不要。1局約${game.durationMinutes}分です。`;
  }
  const solo = SOLO_PLAY_PAGES[game.slug];
  if (solo) return solo.description(game);
  return `${game.title}を登録不要・無料でブラウザからすぐプレイ。${formatPlayers(game)}・約${game.durationMinutes}分。${describeModes(game)}${game.description}`;
}

/** meta keywords 相当（検索エンジンは参照しないが、別名の整理用に description と共用） */
export function getGameKeywords(game: GameMeta): string[] {
  return [game.title, ...getGameAliases(game.slug), ...game.tags, "ルール", "遊び方", "無料", "ブラウザ"];
}

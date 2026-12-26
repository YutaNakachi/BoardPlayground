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
  ludo: ["ルド"],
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
    "13×13の盤に石を交互に置き、縦・横・斜めのどれかに5つ以上並べた方の勝ちです。禁じ手はありません。",
  hex:
    "六角形のマスに交互に石を置き、赤は上と下、青は左と右の辺を自分の石で先につなげば勝ちです。",
  nim:
    "1手で山を1つ選び、石を1個以上取ります。たとえば5個の山なら、1〜5個取れます。最後の石を取った方の勝ちです。",
  "tic-tac-toe":
    "2人で3×3のマスに○と×を交互に置き、縦・横・斜めのどれかに3つ並べた方の勝ちです。",
  "fox-hounds":
    "猟犬は3匹でウサギを囲んで動けなくすれば勝ち。ウサギは猟犬をかわして左端の列に着けば勝ちです。",
  "dots-and-boxes":
    "隣り合う点を結んで箱を作ります。箱を完成させると得点し、続けてもう1本線を引けます。最後に箱を多く取った方の勝ちです。",
  "jirai-glico":
    "全46段の階段で同時にじゃんけんし、勝った側だけがグーなら3段、チョキ・パーなら6段進みます。相手が隠した地雷のある段に止まると10段下がります。先に46段以上進んだ方の勝ちです。",
  checkers:
    "ドラフツとも呼ばれる、8×8の盤で遊ぶ2人用のボードゲームです。12個ずつの駒を黒マスだけで斜めに進め、相手の駒を飛び越えて取ります。奥の段に着くとキングになり、相手の駒をすべて取るか動けなくすれば勝ちです。",
  klondike:
    "トランプ1組で遊ぶ定番のソリティアです。7列の場札を赤と黒が交互になるよう大きい順に重ね、4つの組札にマークごとにAからKまで集めればクリア。山札は1枚めくりと3枚めくりを選べます。",
  spider:
    "トランプで遊ぶソリティアの1つで、このサイト版はスペード1種類だけで遊ぶ入門向けです。10列の場でKからAまで順に並べると、その13枚が取り除かれます。8組すべて取り除けばクリアです。山札は各列に1枚ずつまとめて配ります。",
  "hasami-shogi":
    "9×9の盤で9枚ずつの駒を縦横に動かし、相手の駒を両側からはさんで取る2人用の伝統ゲームです。取った駒が相手より5枚以上多くなれば勝ち。将棋の駒の動きを覚えていなくても遊べます。",
  "mahjong-solitaire":
    "積み重なった麻雀牌から、同じ絵柄の牌を2枚ずつ選んで取り除く1人用の牌合わせパズルです。上に牌が乗っておらず、左右どちらかが空いている牌だけ取れます。36枚すべてを取り除けばクリア。麻雀のルールを知らなくても遊べます。",
  mancala:
    "2人で6つずつの穴を持ち、穴の石をすべて取って反時計回りに1個ずつまいていきます。最後の石が自分のゴールに入ればもう一度、空の自分の穴に入れば向かいの石ごと取れます。最後にゴールの石が多い方の勝ちです。",
  "nine-mens-morris":
    "24個の点がある盤に9個ずつの駒を交互に置き、置き終えたら線に沿って動かします。同じ色を一直線に3つ並べる（ミル）たびに相手の駒を1つ外し、相手の駒が2個以下になるか、相手がどの駒も動かせなくなれば勝ちです。",
  "gravity-four":
    "四目並べとも呼ばれる、7列×6段の盤で遊ぶ2人用ゲームです。列を選んで石を落とすと、石は一番下の空きマスまで落ちます。縦・横・斜めのどれかに先に4つ並べた方の勝ちです。",
  ludo:
    "2〜4人で遊ぶすごろくです。6が出るとコマを盤に出せて、もう一度サイコロを振れます。相手のコマがいるマスにぴったり止まると、相手のコマをコマ置き場に戻せます。自分の4コマを先にすべてゴールさせた人の勝ちです。",
  brandubh:
    "7×7の盤で、王を四隅へ逃がしたい守り側と、王を囲んで捕まえたい攻め側に分かれて戦う2人用の伝統ゲームです。駒は縦横に動き、相手の兵を両側からはさんで取ります。",
  "mini-shogi":
    "ミニ将棋とも呼ばれる、5×5の小さな盤で遊ぶ将棋です。駒の動きや持ち駒・成りは本将棋と同じで、駒は1人6枚。短い時間で決着がつくので、将棋の練習にも向いています。",
  "slide-puzzle":
    "15パズルとも呼ばれる1人用パズルです。空きマスの隣にある数字タイルをスライドさせ、左上から1、2、3…と順に並べれば完成。3×3から6×6まで盤の大きさを選べます。",
  "nebula-link":
    "2〜4人で遊ぶオリジナルの陣取りゲームです。21×21の盤に、ルーレットで出た形のブロックを自分のブロックと角でつなげて置いていきます。中央の星核を、自分のホーム辺につながったブロックで閉じ込めた人の勝ちです。",
  "senkai-senki":
    "5×5の盤で、軽戦車・重戦車・特攻車・指揮車を動かす2人用のオリジナル対戦ゲームです。戦車は砲塔の向いた方向へ射撃し、旋回して向きを変えられます。相手の指揮車を撃破した方の勝ちです。",
  "given-four":
    "4×4の盤と、色・高さ・形・上面の組み合わせがすべて違う16個の駒で遊ぶ2人用の対戦ゲームです。自分が置く駒は相手が選んで渡します。縦・横・斜めに並んだ4つが同じ性質を1つでも持っていたら、4つ目を置いた方の勝ちです。",
  "five-forms":
    "5×5の盤で、師範1つと弟子4つを、手元の型札に描かれた動き方の通りに動かす2人用の対戦ゲームです。使った札は場の札と入れ替わるので、相手の使える動きも変わっていきます。相手の師範を取るか、自分の師範を相手の門に入れれば勝ちです。",
  dejarik:
    "円形の盤で、動き方の違う4種類のクリーチャーを1体ずつ動かして戦う2人用の対戦ゲームです。STAR WARSに登場するデジャリックを、ボドパッ！独自のルールで遊べるようにしました。相手のクリーチャーをすべて取った方の勝ちです。",
  "king-and-spy":
    "漫画『賭博黙示録カイジ』のEカードをモチーフにした2人用のカードゲームです。キングは市民に、市民はスパイに、スパイはキングに勝つ三すくみで、伏せたカードを同時に表にして勝負します。先に3点差をつけた方の勝ちです。",
  "limited-element":
    "漫画『賭博黙示録カイジ』に登場する限定ジャンケンをもとにしたカード勝負です。グー・チョキ・パーのカード4枚ずつと星3つを持ち、カードを伏せて同時に出し、勝つと星を1つ奪います。残りのカードの枚数を読み合う心理戦です。",
  "overheat-chicken":
    "縁まで水を満たした杯に、小・中・大のチップを交互に入れていき、水を溢れさせた方が負けになる2人用の心理戦です。どこで溢れるかは開始時に決まり、2人とも分かりません。漫画『ジョジョの奇妙な冒険』第3部の杯の勝負がモチーフです。",
  reversi:
    "8×8の盤に黒と白の石を交互に置き、相手の石を縦・横・斜めにはさんで自分の色に裏返します。置ける場所がなければパス。最後に盤上の石が多い方の勝ちです。",
};

/** タイトルで、ゲーム名に検索でよく使われる呼び名を添える */
const TITLE_NAMES: Readonly<Partial<Record<string, string>>> = {
  "number-read": "平均の裏側（びじんとうひょう風）",
  "coin-smuggling": "コイン密輸戦（密輸ゲーム風）",
  "monk-memory": "坊主宣言（坊主衰弱風）",
  nim: "石取りゲーム「ニム」",
  klondike: "クロンダイク（ソリティア）",
  "tic-tac-toe": "三目並べ（○×ゲーム）",
  "jirai-glico": "地雷グリコ（階段じゃんけん）",
  checkers: "チェッカー（ドラフツ）",
  spider: "スパイダーソリティア",
  "mahjong-solitaire": "麻雀ソリティア（牌合わせパズル）",
  mancala: "マンカラ（カラハ）",
  "nine-mens-morris": "ナイン・メンズ・モリス（ミューレ）",
  "gravity-four": "四目並べ（重力四目）",
  ludo: "ルドー（すごろくゲーム）",
  brandubh: "タフル（ブランドゥブ）",
  "mini-shogi": "5五将棋（ミニ将棋）",
  "slide-puzzle": "スライドパズル（15パズル）",
  "nebula-link": "ネビュラ・リンク（ブロック陣取りゲーム）",
  "senkai-senki": "砲塔戦棋（戦車の対戦ボードゲーム）",
  "given-four": "シェア四目（駒を渡し合う四目並べ）",
  "five-forms": "五路の型札（札で駒を動かす対戦ゲーム）",
  "king-and-spy": "キング＆スパイ（Eカード風）",
  dejarik: "ホロチェス（デジャリック風）",
  "overheat-chicken": "オーバーヒート・チキンレース（表面張力ゲーム）",
};

function titleName(game: GameMeta): string {
  return TITLE_NAMES[game.slug] ?? game.title;
}

const PLAY_PAGES_WITH_MATCH_DETAILS = new Set([
  "gomoku",
  "tic-tac-toe",
  "hex",
  "nim",
  "jirai-glico",
  "checkers",
  "hasami-shogi",
  "reversi",
  "mancala",
  "nine-mens-morris",
  "gravity-four",
  "brandubh",
  "mini-shogi",
  "senkai-senki",
  "given-four",
  "five-forms",
  "dejarik",
  "limited-element",
]);

/** 個別の文言を使うプレイページ（タイトルの後半と description） */
const CUSTOM_PLAY_PAGES: Readonly<
  Partial<Record<string, { titleSuffix: string; description: (game: GameMeta) => string }>>
> = {
  "number-read": {
    titleSuffix: "CPU対戦・2〜5人でオンライン対戦",
    description: (game) =>
      `平均の裏側は漫画『今際の国のアリス』の「びじんとうひょう」をもとに、6票の平均の8割を狙う数字の心理戦。相手の数字を予想してシミュレーターで試せます。1人ならCPUと、2〜5人ならオンラインや同じ端末で対戦できます。登録不要で約${game.durationMinutes}分です。`,
  },
  "monk-memory": {
    titleSuffix: "CPU対戦・オンライン対戦",
    description: (game) =>
      `坊主宣言は小説『地雷グリコ』の「坊主衰弱」をもとにした和風神経衰弱。CPU対戦・オンライン対戦・同じ端末での対戦に対応。坊主をめくると失点、先に場所を言い当てれば3点獲得。登録不要で1回約${game.durationMinutes}分です。`,
  },
  klondike: {
    titleSuffix: "1枚・3枚めくり対応のトランプゲーム",
    description: (game) =>
      `定番のソリティア、クロンダイクをブラウザで無料プレイ。登録不要でスマホでも遊べます。1枚めくり・3枚めくりを選べて、「1手戻す」や「自動で仕上げる」も使えます。1回約${game.durationMinutes}分です。`,
  },
  spider: {
    titleSuffix: "登録不要のトランプゲーム",
    description: (game) =>
      `スペード1種類で遊べるスパイダーソリティアをブラウザで無料プレイ。登録不要でスマホでも遊べます。1手戻す機能つきで、山札の配布も取り消せます。1回約${game.durationMinutes}分です。`,
  },
  "mahjong-solitaire": {
    titleSuffix: "登録不要のパズルゲーム",
    description: (game) =>
      `積まれた麻雀牌から同じ絵柄のペアを取っていく牌合わせパズルを、ブラウザで無料プレイ。登録不要でスマホでも遊べます。必ずすべての牌を取り除ける並びで始まります。1回約${game.durationMinutes}分です。`,
  },
  "slide-puzzle": {
    titleSuffix: "登録不要のパズルゲーム",
    description: (game) =>
      `数字タイルをスライドさせて順に並べる15パズルを、ブラウザで無料プレイ。3×3から6×6まで盤の大きさを選べ、必ず解ける配置から始まります。登録不要でスマホでも遊べます。1回約${game.durationMinutes}分です。`,
  },
  ludo: {
    titleSuffix: "2〜4人でオンライン対戦",
    description: (game) =>
      `2〜4人で遊ぶすごろくゲーム、ルドーをブラウザで無料プレイ。同じ画面で交代して遊ぶほか、オンラインで友だちと対戦できます。登録不要。1回約${game.durationMinutes}分です。`,
  },
  "nebula-link": {
    titleSuffix: "2〜4人でオンライン対戦",
    description: (game) =>
      `2〜4人で遊ぶオリジナルの陣取りゲーム、ネビュラ・リンクをブラウザで無料プレイ。同じ画面で交代して遊ぶほか、オンラインで友だちと対戦できます。登録不要。1回約${game.durationMinutes}分です。`,
  },
  "king-and-spy": {
    titleSuffix: "2人でオンライン対戦",
    description: (game) =>
      `Eカードをモチーフにした三すくみのカードゲーム、キング＆スパイをブラウザで無料プレイ。同じ画面で交代して遊ぶほか、オンラインで友だちと読み合いの勝負ができます。登録不要。1回約${game.durationMinutes}分です。`,
  },
  "overheat-chicken": {
    titleSuffix: "2人でオンライン対戦",
    description: (game) =>
      `杯を溢れさせたら負けの心理戦、オーバーヒート・チキンレースをブラウザで無料プレイ。同じ画面で交代して遊ぶほか、オンラインで友だちと対戦できます。登録不要。1回約${game.durationMinutes}分です。`,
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

/**
 * 検索結果で上位に出ているのにクリックされていないルールページの、個別のタイトルと description。
 * 検索語に答えつつ、ページを開く理由（遊べる・コツ・細かいルール）を見せる。
 */
const CUSTOM_RULES_PAGES: Readonly<Partial<Record<string, { title: string; description: string }>>> = {
  // 「地雷グリコ ルール」：7位前後・表示39回でクリック0（2026-12-15 までの7日間）
  "jirai-glico": {
    title: "地雷グリコのルールをわかりやすく解説｜作中の階段じゃんけんを無料で遊べる",
    description:
      "小説『地雷グリコ』の階段じゃんけんのルールを解説。グーは3段、チョキ・パーは6段、相手の地雷を踏むと10段下がる。作中の勝負を再現した版を、CPU対戦やオンライン対戦で無料で遊べます。地雷の置き方のコツや、作中にない細かいルールのQ&Aも。",
  },
  // 「別名をドラフツというボードゲームは何」：9位前後・計60回ほど表示でクリック0
  checkers: {
    title: "チェッカー（別名ドラフツ）とは？ルールと遊び方｜無料でCPU・オンライン対戦",
    description:
      "ドラフツはチェッカーの別名（イギリスでの呼び名）。8×8の盤で駒を斜めに進め、相手の駒を飛び越えて取る2人用ボードゲームです。キングへの成り方や連続ジャンプなど細かいルールを解説し、そのままCPU対戦・オンライン対戦で無料で遊べます。",
  },
  // 「五目並べ 何マス」：9位前後でクリック0（2026-12-16 までの7日間）
  gomoku: {
    title: "五目並べのルールと盤の大きさ（何マス？）｜無料でCPU・オンライン対戦",
    description:
      "五目並べの盤は何マス？ 競技では15×15、碁盤なら19×19が使われ、このサイトでは1局が短く済む13×13で遊べます。縦・横・斜めに5つ並べた方の勝ちで、禁じ手はなし。ルールと勝つコツを解説し、そのままCPU対戦・オンライン対戦で無料で遊べます。",
  },
  // 「限定ジャンケン ルール」：9位前後・表示116回でクリック3。「カイジ 限定ジャンケン ルール」「カイジ じゃんけん ルール」でも出ている（2026-12-23 までの7日間）
  "limited-element": {
    title: "限定ジャンケン（カイジ）のルールをわかりやすく解説｜カード12枚と星3つの勝負を無料で遊べる",
    description:
      "漫画『賭博黙示録カイジ』の限定ジャンケンをもとにしたカード勝負のルールを解説。グー・チョキ・パー4枚ずつと星3つで、勝つと相手の星を1つ奪う。作品どおりの部分とサイト版で補ったルールを分けて説明し、残り枚数の読み方のコツも。CPU対戦・オンライン対戦で無料で遊べます。",
  },
  // 「はさみ将棋」：9位前後・表示31回でクリック0（2026-12-23 までの7日間）
  "hasami-shogi": {
    title: "はさみ将棋のルールと駒の取り方｜無料でCPU対戦・オンライン対戦",
    description:
      "はさみ将棋は、縦横に動く9枚ずつの駒で、相手の駒を両側からはさんで取る2人用ゲーム。2枚以上まとめて取れる条件、隅の駒の取り方、間に入ったときの扱いなど、迷いやすいルールをわかりやすく解説します。登録不要で、CPU対戦・オンライン対戦もすぐに遊べます。",
  },
  // 「三目並べ ゲーム ルール」「さんならべ ルール」：8〜11位・ページ全体の表示30回でクリック0（同上）
  "tic-tac-toe": {
    title: "三目並べ（○×ゲーム）のルールと勝つコツ｜CPU対戦・2人対戦で無料で遊べる",
    description:
      "三目並べ（さんもくならべ）は、3×3のマスに○と×を交互に置き、縦・横・斜めのどれかに3つ並べた方が勝つ2人用ゲーム。引き分けになる条件や最初に置くとよい場所のほか、マークが3つまでしか残らず引き分けのない「ローテモード」も紹介。登録不要で、CPU対戦・オンライン対戦もできます。",
  },
  // 「ヘックス ルール」：8位前後でクリック0
  hex: {
    title: "ヘックスのルールをわかりやすく解説｜引き分けのない六角形の陣取り・無料で対戦",
    description:
      "ヘックスは11×11の六角形のマスに石を置き、赤は上と下、青は左と右の辺を先につないだ方が勝つ2人用ゲーム。必ずどちらかが勝ち、引き分けはありません。先手有利をならすスワップ（パイ）ルールや勝つコツも解説。CPU対戦・オンライン対戦で無料で遊べます。",
  },
};

/** 例: 「五目並べのルールと遊び方｜無料でオンライン対戦・CPU対戦」 */
export function buildGameRulesTitle(game: GameMeta): string {
  const custom = CUSTOM_RULES_PAGES[game.slug];
  if (custom) return custom.title;
  const modes = getGamePlayModes(game);
  const labels = [
    modes.online ? "オンライン対戦" : null,
    modes.cpu ? "CPU対戦" : null,
  ].filter((label): label is string => label != null);
  const suffix =
    labels.length > 0
      ? `無料で${labels.join("・")}`
      : modes.solo
        ? "無料で今すぐ遊べる"
        : game.slug === "monk-memory"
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
  const custom = CUSTOM_RULES_PAGES[game.slug];
  if (custom) return custom.description;
  const intro = getGameRulesIntro(game);
  if (intro) return `${game.title}のルールと遊び方。${intro}`;
  const aliases = getGameAliases(game.slug);
  const aliasText = aliases.length > 0 ? `（別名: ${aliases.join("、")}）` : "";
  return `${game.title}${aliasText}のルールと遊び方。${game.description}${formatPlayers(game)}・約${game.durationMinutes}分。${describeModes(game)}登録不要・無料でブラウザからすぐ遊べます。`;
}

export function buildGamePlayTitle(game: GameMeta): string {
  if (PLAY_PAGES_WITH_MATCH_DETAILS.has(game.slug)) {
    return `${titleName(game)}を無料で遊ぶ｜CPU対戦・オンライン対戦`;
  }
  const custom = CUSTOM_PLAY_PAGES[game.slug];
  if (custom) return `${titleName(game)}を無料で遊ぶ｜${custom.titleSuffix}`;
  return `${game.title}を無料でプレイ（ブラウザ版）`;
}

/** プレイページの meta description */
export function buildGamePlayDescription(game: GameMeta): string {
  if (PLAY_PAGES_WITH_MATCH_DETAILS.has(game.slug)) {
    return `${game.title}をブラウザで無料プレイ。1人ならCPU対戦、友だちとは同じ画面やオンラインで対戦できます。登録不要。1局約${game.durationMinutes}分です。`;
  }
  const custom = CUSTOM_PLAY_PAGES[game.slug];
  if (custom) return custom.description(game);
  return `${game.title}を登録不要・無料でブラウザからすぐプレイ。${formatPlayers(game)}・約${game.durationMinutes}分。${describeModes(game)}${game.description}`;
}

/** meta keywords 相当（検索エンジンは参照しないが、別名の整理用に description と共用） */
export function getGameKeywords(game: GameMeta): string[] {
  return [game.title, ...getGameAliases(game.slug), ...game.tags, "ルール", "遊び方", "無料", "ブラウザ"];
}

import { isOnlineGame } from "@/lib/online/types";

export const GAME_TAGS = [
  "ボード",
  "カード",
  "コマ取り",
  "そろえる",
  "あつめる",
  "すごろく",
  "心理戦",
  "運要素",
] as const;
export type GameTag = (typeof GAME_TAGS)[number];

export type GameOrigin = "original" | "classic" | "tribute" | "fiction";
export type GameComplexity = "easy" | "normal" | "hard";

export const ORIGIN_LABEL: Record<GameOrigin, string> = {
  original: "オリジナル",
  classic: "クラシック",
  tribute: "トリビュート",
  fiction: "フィクション",
};

/** 一覧フィルタ・about などの表示順 */
export const GAME_ORIGIN_ORDER: readonly GameOrigin[] = [
  "original",
  "classic",
  "tribute",
  "fiction",
];

export const COMPLEXITY_LABEL: Record<GameComplexity, string> = {
  easy: "易しい",
  normal: "ふつう",
  hard: "やや難しい",
};

export type GameMeta = {
  slug: string;
  title: string;
  description: string;
  origin: GameOrigin;
  players: string;
  playersMin: number;
  playersMax: number;
  durationMinutes: number;
  complexity: GameComplexity;
  cpu: boolean;
  team: boolean;
  tags: GameTag[];
  rulesSummary: string[];
  status: "playable" | "coming-soon";
  /** サイト掲載。ブラウザ実装済みで公開するゲームだけ true。 */
  listed: boolean;
  /** 一覧掲載日 YYYY-MM-DD（listed: true のとき必須） */
  listedAt?: string;
};

const games: GameMeta[] = [
  {
    slug: "number-read",
    title: "平均の裏側",
    description:
      "漫画『今際の国のアリス』の「びじんとうひょう」をもとにした心理戦。6票の平均の8割を狙い、決勝では伏せ札の大小を一度だけ偽れます。",
    origin: "fiction",
    players: "1〜5",
    playersMin: 1,
    playersMax: 5,
    durationMinutes: 10,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["心理戦", "カード", "運要素"],
    rulesSummary: [
      "0〜100の整数を選び、全員の投票と数字カードを合わせた6票の平均の80%に当たる数字（的）を狙います。",
      "予選は的から最も遠い人がライフを失い、残り2人で決勝へ。決勝だけでも遊べます。",
      "決勝では札の大小を1人1回だけ偽れます。的に近い方が1勝、2勝先取です。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-14",
  },
  {
    slug: "monk-memory",
    title: "坊主宣言",
    description:
      "小説『地雷グリコ』の「坊主衰弱」をもとにした神経衰弱。同じ紋の札を集めます。坊主の場所を先に言い当てれば3点！",
    origin: "fiction",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 8,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["カード", "そろえる", "心理戦", "運要素"],
    rulesSummary: [
      "同じ紋をそろえると殿は2点、姫は3点と捨て場から最大3点。成功したらもう一度。",
      "坊主をめくると得点の半分（切り上げ）を捨て場へ。札がそろわなかったときも交代。",
      "坊主宣言は1人1ゲームに2回まで。自分の手番の最初に宣言する。当たれば3点ともう一手、外すと相手に2点を与えて交代。",
      "全8組を取り終えたら得点の多い方が勝ち。同点は引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-14",
  },
  {
    slug: "star-trade",
    title: "スター・トレード",
    description:
      "宇宙商人となり、カードを取引して最高の財宝コンボを揃える、短時間のセットコレクションゲーム。",
    origin: "original",
    players: "2〜4",
    playersMin: 2,
    playersMax: 4,
    durationMinutes: 8,
    complexity: "normal",
    cpu: false,
    team: false,
    tags: ["カード", "心理戦", "運要素"],
    rulesSummary: [
      "各プレイヤーは手札3枚からスタート。手番は山札から1枚引き、手札から1枚を公開エリアに出す。",
      "公開エリアは最大3枚。手札と公開エリアを合わせた点数に、種類ボーナス（2種類+2点、3種類以上+5点）を加える。",
      "全員の公開エリアが3枚になるか、山札が尽きた時点でラウンド終了。3ラウンド後の累計点が最も高いプレイヤーの勝ち。",
      "同点は引き分け。同じ画面で交代して遊び、手番のあいだは他プレイヤーの手札を見ない。",
    ],
    status: "playable",
    listed: false,
  },
  {
    slug: "nebula-link",
    title: "ネビュラ・リンク",
    description:
      "21×21の盤にいろいろな形のブロックを置き、中央の星核を自分の担当する辺の側に閉じ込めれば勝ち。",
    origin: "original",
    players: "2〜4",
    playersMin: 2,
    playersMax: 4,
    durationMinutes: 10,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "心理戦"],
    rulesSummary: [
      "21×21、中央1マスは星核。手番ではルーレットを回して3種から1つ置くか、単マスを使う（単マスはいつでも可）。",
      "初手は自分のホーム辺から。2手目以降は自分のブロックに角だけでつなぐ（辺では接しない）。相手のブロックとは辺でも角でも接してよい。",
      "縦・横・斜めにつながった自分のマスが1つのグループになる。ホーム辺につながったグループで星核を閉じ込めたら即勝ち。",
      "今使える形をどれも置けなければパス。全員が連続パスしたら引き分け。3人では南辺は中立。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-08-01",
  },
  {
    slug: "senkai-senki",
    title: "砲塔戦棋",
    description:
      "砲塔の向きと役割が異なる戦車で、相手の指揮車を撃破する2人用ゲーム。軽戦車・重戦車は射撃、特攻車は体当たり、指揮車は8方向に動けます。",
    origin: "original",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "心理戦"],
    rulesSummary: [
      "5×5の盤。手番は自分の駒1つで、移動・射撃、または旋回権があるときの旋回のいずれか1つ。",
      "指揮車は8方向1マス（体当たり可）。軽戦車は前と斜め前1マス・射程2。重戦車は前1マス・射程3。特攻車は斜め前最大2マスで体当たり可。",
      "軽戦車・重戦車・特攻車は、移動または射撃で手番を終えると旋回権が付く。旋回後は同じ駒で移動または射撃1回（続きでは旋回権なし）。外周で動けないときは180°の救済旋回だけで手番終了。",
      "初期配置は最下段に軽戦車・重戦車・指揮車・特攻車・軽戦車（最上段の相手は左右反転）。相手の指揮車を射撃または体当たりで撃破したプレイヤーの勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-03-01",
  },
  {
    slug: "chrono-split",
    title: "クロノ・スプリット",
    description:
      "過去・現在・未来の断片をタイムラインに並べ、時代の共鳴と時系列の美しさで得点するゲーム。",
    origin: "original",
    players: "2〜4",
    playersMin: 2,
    playersMax: 4,
    durationMinutes: 7,
    complexity: "normal",
    cpu: false,
    team: false,
    tags: ["ボード", "カード", "心理戦", "運要素"],
    rulesSummary: [
      "場に公開された3枚の断片から1枚を取り、自分のタイムライン（5枠）の空いている枠へ置く。",
      "カードの点数に加え、隣り合う同じ時代の組ごとに+2、3時代すべて揃えると+3、左から値が厳密に増加していれば+7。",
      "全員のタイムラインが埋まったら終了。最高点のプレイヤーの勝ち。同点は引き分け。",
    ],
    status: "playable",
    listed: false,
  },
  {
    slug: "reversi",
    title: "リバーシ",
    description:
      "8×8の盤で相手の石を挟んで裏返す、2人用ゲーム。最後に盤上の石が多い方の勝ち。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 8,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り", "心理戦"],
    rulesSummary: [
      "中央に白黒2個ずつ置いた状態から、黒（プレイヤー1）が先手。",
      "縦・横・斜めのいずれかで相手の石を挟める空マスに置き、挟んだ石をすべて裏返す。",
      "置けるマスがなければ自動でパス。2人とも置けなくなったら終了。",
      "石の数が多いプレイヤーの勝ち。同数は引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-08-29",
  },
  {
    slug: "mancala",
    title: "マンカラ・カラハ",
    description:
      "穴に入った石を反時計回りにまき、ゴールへ集める2人用の石まきゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 6,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "あつめる"],
    rulesSummary: [
      "1人6個の穴に石を4個ずつ入れる。自分の穴を選んで石をまき、自分のゴールには入れ、相手のゴールは飛ばす。",
      "最後の石が自分のゴールに入ったら、もう一度まける。自分の空き穴に入り、真向かいにも石があれば、両方の石を自分のゴールに移す。",
      "どちらかの穴がすべて空になったら終了。残りの石は持ち主のゴールへ。",
      "ゴールの石が多い方の勝ち。同数は引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-09-12",
  },
  {
    slug: "gomoku",
    title: "五目並べ",
    description:
      "13×13のマスに交互に石を置き、縦・横・斜めのどれかに5つ以上並べた方の勝ち。禁じ手なし。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 6,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "そろえる", "心理戦"],
    rulesSummary: [
      "空の13×13盤に、先手から交互に石を1つずつ置く。",
      "縦・横・斜めのいずれかで5個以上連続させれば勝ち。6個以上でも勝ち。",
      "禁じ手（三三・四四など）はなし。パスはできない。",
      "盤が埋まっても5連続がなければ引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-09-26",
  },
  {
    slug: "brandubh",
    title: "タフル",
    description: "王を四隅へ逃がす守り側と、王の捕獲を狙う攻め側に分かれて遊ぶ伝統ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り"],
    rulesSummary: [
      "攻め側が先手。王と兵は縦横に動き、玉座と四隅には王だけが入れる。",
      "兵は縦横にはさんで取る。四隅と空の玉座もはさむ側に数える。",
      "王が四隅へ逃げれば守り側の勝ち。王を捕獲すれば攻め側の勝ち。",
      "自分の手番にどの駒も動かせなければ負け。200手で決着しなければ引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-01",
  },
  {
    slug: "checkers",
    title: "チェッカー",
    description:
      "黒マスを斜めに進み、相手を飛び越えて取る2人用ゲーム。奥の段でキングになる。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 8,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り"],
    rulesSummary: [
      "各12個を自分側の手前3段の黒マスに置き、プレイヤー1から開始。",
      "斜め前へ1マス、または斜め前の相手をジャンプして取る。取れる手があるときは必ず取る。",
      "連続ジャンプは同じ駒で続ける。奥の段に着くとキングになり、前後どちらにも進める。",
      "相手の駒がなくなるか、相手が動けなくなれば勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-10-10",
  },
  {
    slug: "nine-mens-morris",
    title: "ナイン・メンズ・モリス",
    description:
      "盤上の24個の点に駒を9個ずつ置き、3つ並べて相手の駒を外していく2人用ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "hard",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り", "そろえる"],
    rulesSummary: [
      "空いている点に交互に置いていき、各9個を置き切ったら隣の空いている点へ動かす。",
      "同じ色が一直線に3つ並んだら、相手の駒を1つ外す（3つ並び以外を優先）。",
      "駒を置き終え、盤上の自分の駒が3個になったら、空いている点ならどこへでも動かせる。",
      "2人とも駒を置き終えたあと、相手の駒が2個以下になるか、相手がどの駒も動かせなくなれば勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-10-24",
  },
  {
    slug: "tic-tac-toe",
    title: "三目並べ",
    description:
      "3×3のマスに×と○を置き、縦・横・斜めのどれかに3つ並べる定番ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 3,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "そろえる"],
    rulesSummary: [
      "空の3×3盤に、×（プレイヤー1）から交互に1マスずつ置く。",
      "縦・横・斜めのいずれかで3つ並べたら勝ち。",
      "ローテモード：4つ目を置くと自分の一番古いマークが消える（オンライン対戦の部屋作成時にも選択可）。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-11-07",
  },
  {
    slug: "gravity-four",
    title: "重力四目",
    description:
      "7列×6段の盤で列を選び石を落とし、4つ以上並べる2人用ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 5,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "そろえる", "心理戦"],
    rulesSummary: [
      "列を選んで石を落とす。満杯の列には置けない。",
      "縦・横・斜めのいずれかで4つ以上連続させれば勝ち。",
      "盤が埋まってもどちらも4つ並べられなければ引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-11-21",
  },
  {
    slug: "given-four",
    title: "シェア四目",
    description:
      "市販のボードゲームを参考にした非公式プレイ版。相手から渡された駒を4×4の盤に置き、共通の性質を持つ駒を4つ並べた方の勝ち。",
    origin: "tribute",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "そろえる", "心理戦"],
    rulesSummary: [
      "市販のボードゲームを参考にした、ボドパッ！独自の非公式版です。権利者が提供する公式版ではありません。",
      "4×4の盤と、色・高さ・形・上面の組み合わせがすべて異なる16個の駒を使う。",
      "相手から渡された駒を空きマスに置き、残りの駒から1つ選んで相手に渡す。先手の最初は渡すだけ。",
      "縦・横・斜めのいずれかに4つ並び、少なくとも1つの性質を共有していれば、その4つ目を置いたプレイヤーの勝ち。全マス埋まって成立しなければ引き分け。",
      "上級ルール（任意）では、隣り合う2×2の正方形も勝ち判定に含める。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-02",
  },
  {
    slug: "dots-and-boxes",
    title: "ドット・アンド・ボックス",
    description:
      "点を線でつないで箱を作り、完成した箱が多い方が勝つ2人用ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 6,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "あつめる"],
    rulesSummary: [
      "盤は3×3〜5×5の箱。隣り合う2点のあいだに、交互に線を1本ずつ引く。",
      "箱を完成させると1箱につき1点入り、続けてもう1本線を引ける。",
      "すべての箱が完成したら終了。箱を多く取った方の勝ち。同数は引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-12-05",
  },
  {
    slug: "nim",
    title: "ニム",
    description:
      "交互に山を1つ選んで石を取り、最後の石を取った方が勝つ2人用の石取りゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 5,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "あつめる"],
    rulesSummary: [
      "最初は石が3個、5個、7個の3つの山から始める。",
      "1つの山を選び、1個以上取り除く。複数の山から同時に取れない。",
      "最後の石を取ったプレイヤーの勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2024-12-19",
  },
  {
    slug: "hex",
    title: "ヘックス",
    description:
      "六角形のマスに石を置き、赤は上と下、青は左と右の辺を先につなげば勝ち。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 8,
    complexity: "hard",
    cpu: true,
    team: false,
    tags: ["ボード", "そろえる", "心理戦"],
    rulesSummary: [
      "11×11の六角マスに交互に1石ずつ置く。",
      "赤は上辺と下辺、青は左辺と右辺をつなげば勝ち。",
      "6方向のいずれかで隣り合う石がつながる。盤が埋まるまでに必ずどちらかが勝つ。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2025-01-02",
  },
  {
    slug: "fox-hounds",
    title: "ウサギと猟犬",
    description:
      "11個の点を線でつないだ盤で、ウサギ1匹が左端を目指し、猟犬3匹が囲んで止めます。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 5,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "心理戦"],
    rulesSummary: [
      "猟犬3匹（左端・左列上下）とウサギ1匹（右端）から開始。猟犬が先手。",
      "線でつながった隣の空き点に1マス進む。取り合いはない。",
      "猟犬は前・斜め前・上下のみ（左へ戻れない）。ウサギは全方向。",
      "ウサギが左端の列に着くか、猟犬が動けなくなるか、猟犬が10手続けて前進しなければウサギの勝ち。ウサギが動けなくなれば猟犬の勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2025-01-16",
  },
  {
    slug: "dejarik",
    title: "ホロチェス",
    description:
      "STAR WARSに登場するデジャリックを、ボドパッ！独自のルールで再現した2人用ゲーム。4種類のクリーチャーを動かし、相手のクリーチャーをすべて取れば勝ちです。",
    origin: "fiction",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り"],
    rulesSummary: [
      "外輪12・中輪12・中央4の28マス。後手から交互に、ホーム半円（外輪6マス）の空きマスへ4体を置く。対戦は先手から。",
      "基本は1手番に移動または攻撃のどちらか一方。攻撃は型ごとのパターンで相手のいるマスへ入り、除去する。",
      "スカウトだけは、同じ手番でまっすぐ2マス動くことも、隣の相手を攻撃することもできる。片方だけでもよい。",
      "相手の4体をすべて除去したプレイヤーの勝ち。自分が残り1体になったら、自分の手番3回以内に相手を取れなければ負け（取れば回数をリセット）。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-10-10",
  },
  {
    slug: "king-and-spy",
    title: "キング＆スパイ",
    description:
      "漫画『賭博黙示録カイジ』のEカードをモチーフにした三すくみのカードゲーム。先に3点差をつけるか、12ラウンド終了時に得点の多い方の勝ち。",
    origin: "fiction",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 5,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["カード", "心理戦"],
    rulesSummary: [
      "『賭博黙示録カイジ』のEカードをモチーフにした三すくみ。キング側はキング1・市民4、スパイ側はスパイ1・市民4。",
      "2人が1枚ずつ伏せて出し、同時に表にする。市民同士なら残った手札で同じラウンドを続ける。次のラウンドでは手札が5枚に戻る。",
      "キング側で勝つと1点、スパイ側で勝つと2点が自分に入る。先に3点差をつけるか、12ラウンド終了時に得点の多い方の勝ち。2ラウンドごとに役を交代する。CPU対戦は3段階の強さから選べ、オンライン対戦ではホストが最初の役を選ぶ。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-10-21",
  },
  {
    slug: "limited-element",
    title: "限定ジャンケン",
    description:
      "漫画『賭博黙示録カイジ』に登場する限定ジャンケンをもとにしたカード勝負。グー・チョキ・パーを4枚ずつと星3つで戦い、相手の星を奪う。",
    origin: "fiction",
    players: "2・4",
    playersMin: 2,
    playersMax: 4,
    durationMinutes: 10,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["カード", "心理戦"],
    rulesSummary: [
      "『賭博黙示録カイジ』の限定ジャンケンをもとにしたルール。各プレイヤーはグー・チョキ・パーを4枚ずつ（計12枚）と星3つを持つ。",
      "2人がカードを1枚ずつ伏せて同時に出し、勝った人が相手から星を1つ取る。あいこなら星は動かない。使ったカードは消える。全員の残り枚数（種類別）は常に公開。",
      "2人対戦は12回勝負で星が多い方の勝ち（同数は引き分け）。途中で星0なら即負け。テーブルではあなたとCPU3人のうち、残った人が2人ずつ組んで勝負する。最後に星が3つ以上あれば生き残り。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-02",
  },
  {
    slug: "overheat-chicken",
    title: "オーバーヒート・チキンレース",
    description:
      "漫画『ジョジョの奇妙な冒険』第3部の杯の勝負をモチーフにした2人用ゲーム。縁まで満たした杯にチップを入れ、溢れさせた方の負け。",
    origin: "fiction",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 5,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["心理戦", "運要素"],
    rulesSummary: [
      "縁まで満たした杯に、小・中・大のチップを1枚ずつ入れる。1手番は最大3枚。1枚以上入れたら「手番を終える」で交代。",
      "溢れない上限は対局の開始時に決まり、両者に見えない。見た目だけではどこで溢れるか分からない。",
      "上限を超えたチップを入れたプレイヤーの負け。先手は開始前に選ぶ。同じ画面で交代するほか、CPU対戦（初級・中級・上級）とオンライン対戦もできる。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-10-22",
  },
  {
    slug: "coin-smuggling",
    title: "コイン密輸戦",
    description:
      "漫画『LIAR GAME』の「密輸ゲーム」をもとにした2人の心理戦。運び屋は何枚隠すか、検査官は費用を払って調べるかを読み合います。",
    origin: "fiction",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["心理戦"],
    rulesSummary: [
      "運び屋と検査官を1回ずつ交代して、全8回。運び屋は手持ち20枚から、毎回0〜10枚を相手に見えないようにカバンへ入れる。",
      "検査官は「通す」（費用なし）・「軽く調べる」（1点、6枚以上なら没収）・「徹底的に調べる」（2点、1枚でもあれば没収、2回まで）から選ぶ。",
      "通ったコインは運び屋の得点、没収したコインは検査官の得点。検査の費用は得点から引く。8回のあと得点の多い方の勝ち。同じ画面での交代のほか、CPU対戦（初級・中級・上級）もできる。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-15",
  },
  {
    slug: "declare-race",
    title: "宣言すごろく",
    description:
      "小説『地雷グリコ』の「だるまさんがかぞえた」から、歩数を先に決める駆け引きを取り入れたすごろく。伏せた札より大きい数も宣言できますが、見破られたら後退！",
    origin: "fiction",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 8,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["すごろく", "カード", "心理戦"],
    rulesSummary: [
      "手札は1〜6のカードが1枚ずつ。手番では1枚を伏せて「◯マス進む」（1〜6）と宣言する。カードより大きい数を言う、うその宣言もできる。",
      "相手は「信じる」か「疑う」を選ぶ。信じたら宣言どおり進む。疑ったらカードを表にし、うそなら宣言した人が2マス戻る（進まない）。正直なら宣言どおり進み、疑った人が2マス戻る。",
      "先に30マス目に着いた方の勝ち（ちょうどでなくてよい）。後手は2マス目から始める。6枚使い切ると手札は全部戻る。同じ画面で交代するほか、CPU対戦（初級・中級・上級）とオンライン対戦もできる。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-18",
  },
  {
    slug: "three-fields",
    title: "三つ場取り",
    description:
      "1〜9の札を3回に分けて、左・中・右の3つの場に伏せて置く2人用の心理戦。場ごとの合計で競い、2つの場を取れば勝ち。2人とも同じ手札で3戦し、勝ち数を競います。",
    origin: "original",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 6,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["カード", "心理戦"],
    rulesSummary: [
      "2人とも1〜9の札を1枚ずつ持つ。1戦は3回に分けて置き、毎回、残りの札から3枚を選んで左・中・右の場に1枚ずつ伏せる。2人とも置いたら同時に表にする。",
      "3回置き終えたら場ごとに札の合計を比べ、大きい方がその場を取る（同点の場はどちらのものでもない）。2つ以上の場を取った方がその戦の勝ち。どちらも届かなければ引き分け。",
      "札は毎戦そろえ直して3戦行い、勝ち数の多い方が勝ち（同数なら引き分け）。同じ画面で交代するほか、CPU対戦（初級・中級・上級）とオンライン対戦もできる。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-21",
  },
  {
    slug: "jirai-glico",
    title: "地雷グリコ",
    description:
      "青崎有吾の小説『地雷グリコ』に登場する階段のじゃんけん勝負。先に地雷を隠して置き、じゃんけんに勝った人が出した手に応じて進みます。相手の地雷を踏むと下がります。",
    origin: "fiction",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 8,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["すごろく", "心理戦", "運要素"],
    rulesSummary: [
      "全46段。両者同時にじゃんけんし、勝った側が進む（グー＝3段、チョキ＝6段、パー＝6段）。先に上り切った側の勝ち。",
      "開始前に各自が相手に見えないよう地雷を3か所置く。相手の地雷の段で止まると10段下がる（0段未満にはならない）。",
      "あいこはやり直し。200回の勝負で決着しなければ、段の高い方の勝ち（同じなら引き分け）。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-02",
  },
  {
    slug: "dominoes",
    title: "ドミノ",
    description:
      "0〜6の目を組み合わせた28枚の牌を、端の数字を合わせて並べる2人用ゲーム。手札を先に出し切れば勝ち。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 8,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["そろえる", "心理戦", "運要素"],
    rulesSummary: [
      "手札は各7枚の牌。残りは山札。先手は好きな牌を1枚場に出す。",
      "次の手番からは、場の左端か右端の数字に合う牌を1枚出す。",
      "出せなければ山札から1枚引く。引いた牌が出せるなら続けて出してよい。山札が空ならパス。",
      "手札を先に出し切ったプレイヤーの勝ち。",
    ],
    status: "playable",
    listed: false,
  },
  {
    slug: "chinese-checkers",
    title: "チャイニーズチェッカー",
    description:
      "六角格子の盤で駒を跳躍し、向かい側のエリアへすべて移動させる2〜4人用ゲーム。",
    origin: "classic",
    players: "2〜4",
    playersMin: 2,
    playersMax: 4,
    durationMinutes: 10,
    complexity: "normal",
    cpu: false,
    team: false,
    tags: ["ボード"],
    rulesSummary: [
      "簡略化した六角盤（81穴）。2人は上下のエリアに各15個。3〜4人は開始位置が変わる。",
      "隣接する空の穴へ1マス進むか、隣の駒を飛び越えて連続ジャンプできる。",
      "自分の駒をすべて向かい側のゴールエリアへ移動させたプレイヤーの勝ち。",
      "1つの穴に駒は1個だけ。重ねられない。",
    ],
    status: "playable",
    listed: false,
  },
  {
    slug: "ludo",
    title: "ルドー",
    description:
      "サイコロの目でコマを進め、4つすべてをゴールさせる、2〜4人用のすごろくゲーム。",
    origin: "classic",
    players: "2〜4",
    playersMin: 2,
    playersMax: 4,
    durationMinutes: 12,
    complexity: "easy",
    cpu: false,
    team: false,
    tags: ["ボード", "コマ取り", "すごろく", "運要素"],
    rulesSummary: [
      "1人4つのコマを持ち、十字型の盤を一周してゴールを目指す。",
      "6が出るまでコマは出せない。6が出たら新しくコマを出すか、場のコマを6マス進める。",
      "相手のコマがいるマスにぴったり止まると、そのコマをコマ置き場へ戻す。",
      "4コマすべてをゴールさせたプレイヤーの勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2025-02-13",
  },
  {
    slug: "backgammon",
    title: "バックギャモン",
    description:
      "2つのサイコロで駒を進め、自陣に集めてベアオフする、簡略ルールの2人用ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 12,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "すごろく", "運要素"],
    rulesSummary: [
      "各15個を標準配置。交互にサイコロ2つを振り、出目ごとに駒を動かす。",
      "相手の駒が2個以上いるマスには入れない。1個だけなら取ってバーへ送る。",
      "全駒が自陣に入ったらベアオフ（盤外へ取り除く）。",
      "先に15個すべてをベアオフしたプレイヤーの勝ち。",
    ],
    status: "playable",
    listed: false,
  },
  {
    slug: "chess",
    title: "チェス",
    description:
      "8×8の盤で駒を動かし、相手のキングをチェックメイトする2人用ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 25,
    complexity: "hard",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り", "心理戦"],
    rulesSummary: [
      "標準配置。プレイヤー1（白）から開始。",
      "各駒の動きに従い1手。自分のキングをチェックにさらす手は不可。",
      "キャスリング・ポーン昇格（クイーン）・アンパッサンに対応。",
      "チェックメイトで勝ち。ステイルメイトは引き分け。",
    ],
    status: "playable",
    listed: false,
  },
  {
    slug: "shogi",
    title: "将棋",
    description:
      "9×9の盤で駒を動かし、持ち駒を打ち込んで相手の玉を詰める2人用ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 40,
    complexity: "hard",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り", "心理戦"],
    rulesSummary: [
      "標準配置。先手（プレイヤー1）から開始。",
      "駒を動かすか、持ち駒を空マスに打つ。敵陣入りは自動成り。",
      "王手をかけたまま受けられる手がなくなれば詰み。",
      "打ち歩詰め・千日手などの競技ルールは採用しない。",
    ],
    status: "playable",
    listed: false,
  },
  {
    slug: "mini-shogi",
    title: "5五将棋",
    description:
      "5×5の小さな盤で遊ぶ将棋です。持ち駒を打ったり、駒を成ったりできます。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 12,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り", "心理戦"],
    rulesSummary: [
      "5×5盤。先手・後手が点対称の初期配置で対局開始。",
      "敵陣の最奥段に入る・出るときに成れる（歩は最奥段で強制成り）。",
      "相手の玉を詰めるか取れば勝ち。同一局面が4回現れたら後手の勝ち（千日手）。",
      "二歩・最奥段への歩打ちは禁止。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2025-02-27",
  },

  {
    slug: "hasami-shogi",
    title: "はさみ将棋",
    description: "駒を縦か横に動かし、相手の駒を両端からはさんで取る2人用の伝統ゲーム。",
    origin: "classic",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "easy",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り"],
    rulesSummary: [
      "先手・後手は9枚ずつ並べ、交互に駒を縦横へ動かす。",
      "相手の駒を両端からはさむか、隅の両隣をふさいで取る。",
      "取った駒が相手より5枚以上多くなると勝ち。自分の手番にどの駒も動かせなければ負け。",
      "300手で取った枚数が多い方の勝ち。同数は引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-01",
  },
  {
    slug: "klondike",
    title: "クロンダイク",
    description:
      "赤と黒を交互に重ねながら、4つのマークをAからKまでそろえるトランプのソリティア。1枚めくり・3枚めくりを選べる。",
    origin: "classic",
    players: "1",
    playersMin: 1,
    playersMax: 1,
    durationMinutes: 8,
    complexity: "normal",
    cpu: false,
    team: false,
    tags: ["カード", "運要素"],
    rulesSummary: [
      "場の列（タブロー）7列・組札4つ・山札の標準構成。山札は1枚めくり・3枚めくりから選ぶ（3枚めくりでも使えるのは捨て札の一番上だけ）。",
      "表向きのカードを場の列のあいだ、または組札へ移動できる。",
      "場では赤と黒を交互に、数字が1つずつ小さくなるように重ねる。空の列にはキングだけを置ける。組札はマークごとにAからKまで順に重ねる。",
      "4つの組札をすべて完成させれば勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-02",
  },
  {
    slug: "spider",
    title: "スパイダー",
    description:
      "スペードだけを使い、10列の場でKからAまでの並びを8組作るトランプのソリティア。",
    origin: "classic",
    players: "1",
    playersMin: 1,
    playersMax: 1,
    durationMinutes: 12,
    complexity: "normal",
    cpu: false,
    team: false,
    tags: ["カード", "そろえる", "運要素"],
    rulesSummary: [
      "10列に54枚を配る。空列には表向きのカードを置ける。",
      "数字が1つずつ小さくなるように並んだカードはまとめて動かせる。",
      "スペードのKからAまで13枚がそろうと、自動で取り除かれる。",
      "8組すべて完成すれば勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-02",
  },
  {
    slug: "mahjong-solitaire",
    title: "麻雀ソリティア",
    description:
      "積み重なった牌から同じ絵柄のペアを取り、18組すべてを取り除く1人用パズル。",
    origin: "classic",
    players: "1",
    playersMin: 1,
    playersMax: 1,
    durationMinutes: 6,
    complexity: "easy",
    cpu: false,
    team: false,
    tags: ["そろえる", "運要素"],
    rulesSummary: [
      "36枚の牌（18組）を重ねて並べる。上に別の牌が乗っておらず、左右の少なくとも一方が開いている牌だけ選べる。",
      "同じ種類の牌を2枚選んで取り除く。",
      "取り除けるペアがなくなったら行き詰まり（負け）。シャッフル機能はない。",
      "盤上の牌をすべて取り除けば勝ち。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-02",
  },
  {
    slug: "slide-puzzle",
    title: "スライドパズル",
    description:
      "4×4の盤で1〜15のタイルを順に並べる1人用パズル。",
    origin: "classic",
    players: "1",
    playersMin: 1,
    playersMax: 1,
    durationMinutes: 5,
    complexity: "easy",
    cpu: false,
    team: false,
    tags: ["ボード", "そろえる"],
    rulesSummary: [
      "1〜15のタイルと空きマス1つの4×4盤。",
      "空きマスに隣接するタイルをタップしてスライドする。",
      "左上から1, 2, 3 … 15の順に並べ、空きマスを右下にすれば完成。",
      "手数制限なし。完成でクリア。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2025-03-13",
  },
  {
    slug: "five-forms",
    title: "五路の型札",
    description:
      "5×5の盤で型札のとおりに駒を動かす2人用の非公式版。相手の師範を取るか、自分の師範が相手の門に入れば勝ち。",
    origin: "tribute",
    players: "2",
    playersMin: 2,
    playersMax: 2,
    durationMinutes: 10,
    complexity: "normal",
    cpu: true,
    team: false,
    tags: ["ボード", "コマ取り", "カード"],
    rulesSummary: [
      "市販のボードゲームを参考にした、ボドパッ！独自の非公式版です。権利者が提供する公式版ではありません。",
      "毎局、16種の型札から5枚を配り、各自2枚・場に1枚。手番では自分の札1枚の型どおりに駒を1つ動かす。",
      "使った札は場の札と交換する。どちらでも動けないときは札の交換だけ行う。",
      "相手の師範を取るか、自分の師範を相手陣の門へ入れたら勝ち。200手で引き分け。",
    ],
    status: "playable",
    listed: true,
    listedAt: "2026-12-02",
  },
];

/** 登録済みゲーム全件（`listed` 未掲載も含む）。管理用・生成スクリプト向け */
export function getAllRegisteredGames(): readonly GameMeta[] {
  return games;
}

export function getAllGames(): GameMeta[] {
  return games.filter((game) => game.listed);
}

export function getGameBySlug(slug: string): GameMeta | undefined {
  return getAllGames().find((g) => g.slug === slug);
}

/** 掲載前（`listed: false`）でもプレイ・ルール直リンク用 */
export function getRegisteredGameBySlug(slug: string): GameMeta | undefined {
  return games.find((g) => g.slug === slug);
}

const ORIGIN_ORDER: GameOrigin[] = [...GAME_ORIGIN_ORDER];
const COMPLEXITY_ORDER: GameComplexity[] = ["easy", "normal", "hard"];

export function getCatalogTags(list: GameMeta[] = getAllGames()): GameTag[] {
  const used = new Set(list.flatMap((game) => game.tags));
  return GAME_TAGS.filter((tag) => used.has(tag));
}

export function getCatalogOrigins(list: GameMeta[] = getAllGames()): GameOrigin[] {
  const used = new Set(list.map((game) => game.origin));
  return ORIGIN_ORDER.filter((origin) => used.has(origin));
}

export function getCatalogComplexities(
  list: GameMeta[] = getAllGames()
): GameComplexity[] {
  const used = new Set(list.map((game) => game.complexity));
  return COMPLEXITY_ORDER.filter((complexity) => used.has(complexity));
}

export type PlayerBucket = "solo" | "two" | "threePlus";
export type DurationBucket = "short" | "medium" | "long";

const PLAYER_BUCKET_ORDER: PlayerBucket[] = ["solo", "two", "threePlus"];
const DURATION_BUCKET_ORDER: DurationBucket[] = ["short", "medium", "long"];

export const PLAYER_BUCKET_LABEL: Record<PlayerBucket, string> = {
  solo: "1人",
  two: "2人",
  threePlus: "3人以上",
};

export const DURATION_BUCKET_LABEL: Record<DurationBucket, string> = {
  short: "短い（〜5分）",
  medium: "ふつう（〜10分）",
  long: "やや長め（11分〜）",
};

export function matchesPlayerBucket(
  game: GameMeta,
  bucket: PlayerBucket
): boolean {
  switch (bucket) {
    case "solo":
      return game.playersMin === 1 && game.playersMax === 1;
    case "two":
      return game.playersMin <= 2 && game.playersMax >= 2;
    case "threePlus":
      return game.playersMax >= 3;
  }
}

export function matchesDurationBucket(
  game: GameMeta,
  bucket: DurationBucket
): boolean {
  switch (bucket) {
    case "short":
      return game.durationMinutes <= 5;
    case "medium":
      return game.durationMinutes >= 6 && game.durationMinutes <= 10;
    case "long":
      return game.durationMinutes >= 11;
  }
}

export function getCatalogPlayerBuckets(
  list: GameMeta[] = getAllGames()
): PlayerBucket[] {
  return PLAYER_BUCKET_ORDER.filter((bucket) =>
    list.some((game) => matchesPlayerBucket(game, bucket))
  );
}

export function getCatalogDurationBuckets(
  list: GameMeta[] = getAllGames()
): DurationBucket[] {
  return DURATION_BUCKET_ORDER.filter((bucket) =>
    list.some((game) => matchesDurationBucket(game, bucket))
  );
}

export function catalogHasCpu(list: GameMeta[] = getAllGames()): boolean {
  return list.some((game) => game.cpu);
}

export function catalogHasTeam(list: GameMeta[] = getAllGames()): boolean {
  return list.some((game) => game.team);
}

export function catalogHasOnline(list: GameMeta[] = getAllGames()): boolean {
  return list.some((game) => isOnlineGame(game.slug));
}

export type CatalogFilters = {
  query: string;
  origins: GameOrigin[];
  complexities: GameComplexity[];
  playerBuckets: PlayerBucket[];
  durationBuckets: DurationBucket[];
  cpu: boolean;
  team: boolean;
  online: boolean;
  tags: GameTag[];
};

export const EMPTY_CATALOG_FILTERS: CatalogFilters = {
  query: "",
  origins: [],
  complexities: [],
  playerBuckets: [],
  durationBuckets: [],
  cpu: false,
  team: false,
  online: false,
  tags: [],
};

function normalizeCatalogQuery(query: string): string {
  return query.trim().toLowerCase();
}

export function matchesCatalogQuery(game: GameMeta, query: string): boolean {
  const normalized = normalizeCatalogQuery(query);
  if (!normalized) return true;

  const haystack = [
    game.title,
    game.description,
    game.slug.replace(/-/g, " "),
    game.players,
    ORIGIN_LABEL[game.origin],
    COMPLEXITY_LABEL[game.complexity],
    ...game.tags,
    ...game.rulesSummary,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(normalized);
}

export function countSidebarFilters(filters: CatalogFilters): number {
  return (
    (normalizeCatalogQuery(filters.query) ? 1 : 0) +
    filters.origins.length +
    filters.complexities.length +
    filters.playerBuckets.length +
    filters.durationBuckets.length +
    (filters.cpu ? 1 : 0) +
    (filters.team ? 1 : 0) +
    (filters.online ? 1 : 0)
  );
}

export function countCatalogFilters(filters: CatalogFilters): number {
  return countSidebarFilters(filters) + filters.tags.length;
}

export function matchesCatalogFilters(game: GameMeta, filters: CatalogFilters): boolean {
  if (!matchesCatalogQuery(game, filters.query)) return false;
  if (filters.origins.length > 0 && !filters.origins.includes(game.origin)) {
    return false;
  }
  if (
    filters.complexities.length > 0 &&
    !filters.complexities.includes(game.complexity)
  ) {
    return false;
  }
  if (
    filters.playerBuckets.length > 0 &&
    !filters.playerBuckets.some((bucket) => matchesPlayerBucket(game, bucket))
  ) {
    return false;
  }
  if (
    filters.durationBuckets.length > 0 &&
    !filters.durationBuckets.some((bucket) => matchesDurationBucket(game, bucket))
  ) {
    return false;
  }
  if (filters.cpu && !game.cpu) return false;
  if (filters.team && !game.team) return false;
  if (filters.online && !isOnlineGame(game.slug)) return false;
  if (!filters.tags.every((tag) => game.tags.includes(tag))) return false;
  return true;
}

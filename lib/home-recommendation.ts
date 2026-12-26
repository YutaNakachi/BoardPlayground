import type { GameMeta } from "@/lib/games";

const RECOMMENDATION_GROUPS = [
  {
    label: "ひとりで",
    choices: [
      { slug: "mahjong-solitaire", reason: "同じ絵柄の牌を探し、ペアを取り除きます。" },
      { slug: "klondike", reason: "赤と黒を交互に重ねて、4つの組札を作ります。" },
      { slug: "spider", reason: "スペードをKからAまで並べるトランプゲームです。" },
    ],
  },
  {
    label: "友だちと",
    choices: [
      { slug: "reversi", reason: "相手の石を挟んで裏返し、盤上の石を増やします。" },
      { slug: "dots-and-boxes", reason: "点をつないで箱を作ると、もう一手打てます。" },
    ],
  },
  {
    label: "短時間で",
    choices: [
      { slug: "fox-hounds", reason: "ウサギは逃げ切り、猟犬は3匹で囲います。" },
      { slug: "tic-tac-toe", reason: "縦・横・斜めのどれかに3つ並べる定番ゲームです。" },
    ],
  },
];

export type HomeRecommendation = {
  label: string;
  game: GameMeta;
  reason: string;
};

/** today は日本時間の日付（YYYY-MM-DD）。日替わりで1本ずつ選ぶ */
export function getHomeRecommendations(games: readonly GameMeta[], today: string): HomeRecommendation[] {
  const day = Math.floor(Date.parse(today) / 86_400_000);
  const playable = new Map(games.filter((game) => game.listed && game.status === "playable")
    .map((game) => [game.slug, game]));

  return RECOMMENDATION_GROUPS.flatMap(({ label, choices }) => {
    const available = choices.flatMap(({ slug, reason }) => {
      const game = playable.get(slug);
      return game ? [{ label, game, reason }] : [];
    });
    return available.length > 0 ? [available[day % available.length]] : [];
  });
}

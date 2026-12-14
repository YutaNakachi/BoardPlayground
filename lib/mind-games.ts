import type { GameMeta } from "@/lib/games";

const scenes = [
  {
    slug: "jirai-glico",
    theme: "罠を読む",
    question: "6段進むか、あえて3段で止まるか。",
    scene: "いまは12段目。チョキかパーで勝てば18段目へ。一気に進みたいけれど、そこに相手の地雷があれば8段目まで逆戻りです。グーで勝って15段目を狙う？　それも相手の読み通りかもしれません。",
  },
  {
    slug: "number-read",
    theme: "数字を読む",
    question: "相手は「小さい札」と宣言。信じる？",
    scene: "決勝で相手が伏せたのは、10〜30の小さい札か、70〜90の大きい札。相手にはまだ一度だけ嘘をつくチャンスがあります。宣言を信じる場合と疑う場合で、狙う数字はどれだけ変わるでしょう？　予想シミュレーターで比べてみよう。",
  },
  {
    slug: "monk-memory",
    theme: "記憶で勝つ",
    question: "残り1回の宣言、ここで使う？",
    scene: "同じ紋の札を探す神経衰弱。場に残った伏せ札は3枚。うち2枚はペアで、1枚が坊主です。坊主の場所を宣言して当てれば3点、外せば相手に2点。さっき相手がめくった札、覚えていますか？",
  },
  {
    slug: "king-and-spy",
    theme: "裏をかく",
    question: "市民が3回続いた。次こそキング？",
    scene: "あなたの手にはスパイと市民が1枚ずつ。相手にはキングと市民が残っています。スパイはキングに勝てば2点を獲得できますが、市民には負けます。相手が切り札を出す瞬間を読めるでしょうか。",
  },
  {
    slug: "limited-element",
    theme: "手札を数える",
    question: "負けない手で、勝ち切れる？",
    scene: "相手のパーは残り0枚。グーを出せば負けません。でも、こちらのグーも残り1枚。相手がグーであいこを狙うと読んだら、あえてパーで星を取りにいく手もあります。",
  },
  {
    slug: "overheat-chicken",
    theme: "引き際を探る",
    question: "杯の縁まで水が来た。もう1枚？",
    scene: "小さなチップを1枚入れても、水はこぼれませんでした。あと2枚まで入れられますが、杯の限界は2人とも知りません。ここで相手に渡すか、もう少しだけ水面を上げておくか。",
  },
];

export function mindGamePicks(games: readonly GameMeta[]) {
  return scenes.flatMap(scene => {
    const game = games.find(g => g.slug === scene.slug && g.listed && g.status === "playable");
    return game ? [{ ...scene, game }] : [];
  });
}

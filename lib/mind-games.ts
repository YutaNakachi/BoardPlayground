import type { GameMeta } from "@/lib/games";

const scenes = [
  {
    slug: "jirai-glico",
    theme: "罠を読む",
    question: "6段進むか、あえて3段で止まるか。",
    scene: "いまは12段目。チョキかパーで勝てば18段目へ。一気に進みたいけれど、そこに相手の地雷があれば8段目まで逆戻りです。グーで勝って15段目を狙う？　それも相手の読み通りかもしれません。",
    themeEn: "Read the traps",
    questionEn: "Climb six steps, or stop at three?",
    sceneEn: "You are on step 12. Win with Scissors or Paper and you reach step 18. It is tempting to rush ahead, but if your rival hid a trap there, you drop back to step 8. Win with Rock to land on 15 instead? That might be exactly what your rival expects.",
  },
  {
    slug: "number-read",
    theme: "数字を読む",
    question: "相手は「小さい札」と宣言。信じる？",
    scene: "決勝で相手が伏せたのは、10〜30の小さい札か、70〜90の大きい札。相手にはまだ一度だけ嘘をつくチャンスがあります。宣言を信じる場合と疑う場合で、狙う数字はどれだけ変わるでしょう？　予想シミュレーターで比べてみよう。",
    themeEn: "Read the numbers",
    questionEn: "Your rival says “low card.” Do you believe it?",
    sceneEn: "In the final, your rival hid either a low card (10–30) or a high card (70–90), and they can still lie once. How far does your best number move if you trust the claim, or if you doubt it? Compare both with the prediction simulator.",
  },
  {
    slug: "monk-memory",
    theme: "記憶で勝つ",
    question: "残り1回の宣言、ここで使う？",
    scene: "同じ紋の札を探す神経衰弱。場に残った伏せ札は3枚。うち2枚はペアで、1枚が坊主です。坊主の場所を宣言して当てれば3点、外せば相手に2点。さっき相手がめくった札、覚えていますか？",
    themeEn: "Win with memory",
    questionEn: "One call left. Use it now?",
    sceneEn: "A pairs game of matching crests. Three cards are left face down: two make a pair and one is a monk. Call the monk’s spot correctly for 3 points, or miss and give your rival 2. Do you remember the card your rival just flipped?",
  },
  {
    slug: "king-and-spy",
    theme: "裏をかく",
    question: "市民が3回続いた。次こそキング？",
    scene: "あなたの手にはスパイと市民が1枚ずつ。相手にはキングと市民が残っています。スパイはキングに勝てば2点を獲得できますが、市民には負けます。相手が切り札を出す瞬間を読めるでしょうか。",
    themeEn: "Outwit your rival",
    questionEn: "Three Citizens in a row. Is the King next?",
    sceneEn: "You hold the Spy and one Citizen. Your rival has the King and one Citizen. Beat the King with your Spy for 2 points, but a Citizen beats your Spy. Can you read the moment your rival plays their trump?",
  },
  {
    slug: "coin-smuggling",
    theme: "中身を隠す",
    question: "相手の徹底検査は残り1回。何枚入れる？",
    scene: "手持ちは14枚、運べるのはあと2回。5枚までなら軽い検査は抜けられますが、徹底検査なら1枚でも没収です。相手はその1回をいつ使うのか。ここで多めに入れて勝負する？　少なく運んで、最後に賭ける？",
    themeEn: "Hide the load",
    questionEn: "One full search left. How many coins do you pack?",
    sceneEn: "You have 14 coins and two runs left. Five or fewer slip past a light search, but a full search finds even one. When will your rival use their last full search? Pack heavy now, or carry little and gamble on the final run?",
  },
  {
    slug: "limited-element",
    theme: "手札を数える",
    question: "負けない手で、勝ち切れる？",
    scene: "相手のパーは残り0枚。グーを出せば負けません。でも、こちらのグーも残り1枚。相手がグーであいこを狙うと読んだら、あえてパーで星を取りにいく手もあります。",
    themeEn: "Count the cards",
    questionEn: "Play safe, or go for the win?",
    sceneEn: "Your rival has no Paper left, so Rock cannot lose. But this is also your last Rock. If you think your rival will go for a tie with Rock, you could play Paper and take a star.",
  },
  {
    slug: "overheat-chicken",
    theme: "引き際を探る",
    question: "杯の縁まで水が来た。もう1枚？",
    scene: "小さなチップを1枚入れても、水はこぼれませんでした。あと2枚まで入れられますが、杯の限界は2人とも知りません。ここで相手に渡すか、もう少しだけ水面を上げておくか。",
    themeEn: "Know when to stop",
    questionEn: "The water is at the brim. One more chip?",
    sceneEn: "You dropped in a small chip and the cup held. You may add two more, but neither of you knows the cup’s limit. Pass the cup now, or push the water a little higher first?",
  },
];

export function mindGamePicks(games: readonly GameMeta[]) {
  return scenes.flatMap(scene => {
    const game = games.find(g => g.slug === scene.slug && g.listed && g.status === "playable");
    return game ? [{ ...scene, game }] : [];
  });
}

import { shuffle } from "@/lib/game-engine/shuffle";

const crests = ["松", "竹", "梅", "月", "雪", "鶴", "桜", "藤"] as const;
export type Card = (typeof crests)[number] | "坊主";

export function role(card: Card) {
  if (card === "坊主") return "坊主";
  return card === "桜" || card === "藤" ? "姫" : "殿";
}

type Outcome = {
  message: string;
  messageEn: string;
  again: boolean;
  remove: number[];
};

export type MemoryGame = {
  cards: (Card | null)[];
  player: number;
  scores: number[];
  pot: number;
  calls: number[];
  calling: boolean;
  open: number[];
  outcome: Outcome | null;
};

export function startMemory(): MemoryGame {
  return {
    cards: shuffle<Card>([...crests, ...crests, "坊主", "坊主", "坊主", "坊主"]),
    player: 0,
    scores: [0, 0],
    pot: 0,
    calls: [2, 2],
    calling: false,
    open: [],
    outcome: null,
  };
}

export function finished(game: MemoryGame) {
  return game.cards.every((card) => !card || card === "坊主");
}

export function canCall(game: MemoryGame) {
  return game.open.length === 0 && game.calls[game.player] > 0 &&
    game.cards.includes("坊主") && !finished(game);
}

export function reveal(game: MemoryGame, index: number): MemoryGame {
  const { player, cards, calling } = game;
  const card = cards[index];
  if (!card || game.outcome || game.open.includes(index) || finished(game)) return game;

  const open = [...game.open, index];
  const scores = [...game.scores];
  const calls = [...game.calls];
  let pot = game.pot;
  let outcome: Outcome | null = null;
  if (calling) {
    calls[player]--;
    if (card === "坊主") {
      scores[player] += 3;
      outcome = { messageEn: "Correct! +3", message: "宣言成功！ ＋3点", again: true, remove: open };
    } else {
      scores[1 - player] += 2;
      outcome = { messageEn: "Miss! Opponent +2", message: "宣言失敗 · 相手に2点", again: false, remove: [] };
    }
  } else if (card === "坊主") {
    const loss = Math.ceil(scores[player] / 2);
    scores[player] -= loss;
    pot += loss;
    outcome = { messageEn: `Monk! ${loss} to the pot`, message: `坊主！ 捨て場へ${loss}点`, again: false, remove: [index] };
  } else if (open.length === 2) {
    if (cards[open[0]] === card) {
      const princess = role(card) === "姫";
      const bonus = princess ? Math.min(3, pot) : 0;
      const points = (princess ? 3 : 2) + bonus;
      scores[player] += points;
      pot -= bonus;
      outcome = {
        messageEn: `${princess ? "Princess" : "Lord"} pair +${points}` + (bonus ? ` (${bonus} from pot)` : ""),
        message: `${role(card)}のペア！ ＋${points}点` + (bonus ? `（捨て場から${bonus}点）` : ""),
        again: true,
        remove: open,
      };
    } else {
      outcome = { messageEn: "No match", message: "紋が違います", again: false, remove: [] };
    }
  }
  return { ...game, scores, calls, pot, open, outcome, calling: false };
}

export function advance(game: MemoryGame): MemoryGame {
  const { outcome } = game;
  if (!outcome) return game;
  return {
    ...game,
    cards: game.cards.map((card, i) => outcome.remove.includes(i) ? null : card),
    player: outcome.again ? game.player : 1 - game.player,
    open: [],
    outcome: null,
  };
}

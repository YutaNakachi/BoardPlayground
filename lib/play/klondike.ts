import {
  canPlaceKlondikeFoundation,
  canPlaceKlondikeTableau,
  createDeck,
  isBlackSuit,
  rankValue,
  type PlayingCard,
  type Suit,
} from "@/lib/play/cards";

export type TableauCard = {
  card: PlayingCard;
  faceUp: boolean;
};

/** 山札を1回タップしたときにめくる枚数（1枚めくり / 3枚めくり） */
export type KlondikeDrawCount = 1 | 3;

export type KlondikeState = {
  tableau: TableauCard[][];
  foundations: Record<Suit, PlayingCard[]>;
  stock: PlayingCard[];
  waste: PlayingCard[];
  drawCount: KlondikeDrawCount;
};

const SUITS: Suit[] = ["spade", "heart", "diamond", "club"];

/** deck は配る順（先頭28枚を列ごとに配り、残りが山札。末尾が山札の一番上） */
export function initialKlondike(
  drawCount: KlondikeDrawCount = 1,
  deck: PlayingCard[] = createDeck(1)
): KlondikeState {
  const tableau: TableauCard[][] = Array.from({ length: 7 }, () => []);
  let i = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = deck[i++];
      tableau[col].push({ card, faceUp: row === col });
    }
  }
  return {
    tableau,
    foundations: { spade: [], heart: [], diamond: [], club: [] },
    stock: deck.slice(i),
    waste: [],
    drawCount,
  };
}

export function klondikeWon(state: KlondikeState): boolean {
  return SUITS.every((suit) => state.foundations[suit].length === 13);
}

/**
 * 山札の上から count 枚（足りなければある分だけ）を、めくった順に捨て札へ積む。
 * 山札が空なら捨て札を裏返して山札に戻す。
 */
export function drawKlondike(
  state: KlondikeState,
  count: KlondikeDrawCount = state.drawCount
): KlondikeState {
  if (state.stock.length === 0) {
    if (state.waste.length === 0) return state;
    return { ...state, stock: [...state.waste].reverse(), waste: [] };
  }
  const n = Math.min(count, state.stock.length);
  const drawn = state.stock.slice(-n).reverse();
  return {
    ...state,
    stock: state.stock.slice(0, -n),
    waste: [...state.waste, ...drawn],
  };
}

function isValidTableauRun(cards: TableauCard[]): boolean {
  for (let i = 0; i < cards.length - 1; i++) {
    if (!cards[i].faceUp || !cards[i + 1].faceUp) return false;
    if (!canPlaceKlondikeTableau(cards[i].card, cards[i + 1].card)) return false;
  }
  return true;
}

export type KlondikeSource =
  | { kind: "waste" }
  | { kind: "tableau"; col: number; from: number }
  | { kind: "foundation"; suit: Suit };

export type KlondikeTarget =
  | { kind: "foundation"; suit: Suit }
  | { kind: "tableau"; col: number };

export function canMoveKlondike(
  state: KlondikeState,
  source: KlondikeSource,
  target: KlondikeTarget
): boolean {
  const moving = getMovingCards(state, source);
  if (moving.length === 0) return false;
  const top = moving[0].card;

  if (target.kind === "foundation") {
    if (moving.length !== 1) return false;
    if (top.suit !== target.suit) return false;
    const pile = state.foundations[target.suit];
    const current = pile.length ? pile[pile.length - 1] : null;
    return canPlaceKlondikeFoundation(current, top);
  }

  const col = state.tableau[target.col];
  const dest = col.length ? col[col.length - 1].card : null;
  return canPlaceKlondikeTableau(dest, top);
}

function getMovingCards(state: KlondikeState, source: KlondikeSource): TableauCard[] {
  if (source.kind === "waste") {
    if (!state.waste.length) return [];
    return [{ card: state.waste[state.waste.length - 1], faceUp: true }];
  }
  if (source.kind === "foundation") {
    const pile = state.foundations[source.suit];
    if (!pile.length) return [];
    return [{ card: pile[pile.length - 1], faceUp: true }];
  }
  const col = state.tableau[source.col];
  const run = col.slice(source.from);
  if (!run.length || !run[0].faceUp) return [];
  if (!isValidTableauRun(run)) return [];
  return run;
}

export function applyKlondikeMove(
  state: KlondikeState,
  source: KlondikeSource,
  target: KlondikeTarget
): KlondikeState | null {
  if (!canMoveKlondike(state, source, target)) return null;
  const moving = getMovingCards(state, source);
  const next: KlondikeState = {
    tableau: state.tableau.map((c) => [...c]),
    foundations: {
      spade: [...state.foundations.spade],
      heart: [...state.foundations.heart],
      diamond: [...state.foundations.diamond],
      club: [...state.foundations.club],
    },
    stock: [...state.stock],
    waste: [...state.waste],
    drawCount: state.drawCount,
  };

  if (source.kind === "waste") next.waste.pop();
  else if (source.kind === "foundation") next.foundations[source.suit].pop();
  else next.tableau[source.col] = next.tableau[source.col].slice(0, source.from);

  if (target.kind === "foundation") {
    next.foundations[target.suit].push(moving[0].card);
  } else {
    next.tableau[target.col].push(...moving);
  }

  if (source.kind === "tableau") {
    const col = next.tableau[source.col];
    if (col.length && !col[col.length - 1].faceUp) {
      col[col.length - 1] = { ...col[col.length - 1], faceUp: true };
    }
  }
  return next;
}

/**
 * 場で使い道がなくなったカードか。A・2 は常に安全。それ以外は、反対色の組札が
 * 両方とも「1つ下」まで進んでいれば、そのカードに重ねるカードはもう場に出てこない。
 */
export function isSafeKlondikeFoundationCard(state: KlondikeState, card: PlayingCard): boolean {
  const value = rankValue(card.rank);
  if (value <= 2) return true;
  const opposite = SUITS.filter((s) => isBlackSuit(s) !== isBlackSuit(card.suit));
  return opposite.every((s) => state.foundations[s].length >= value - 1);
}

/** 置けるカードのうち「安全な」ものだけを組札へ送る（移動のたびに呼ぶ） */
export function autoFoundationKlondike(state: KlondikeState): KlondikeState {
  let current = state;
  for (;;) {
    let moved: KlondikeState | null = null;
    const sources: KlondikeSource[] = [{ kind: "waste" }];
    for (let col = 0; col < 7; col++) {
      const column = current.tableau[col];
      if (column.length) sources.push({ kind: "tableau", col, from: column.length - 1 });
    }
    for (const source of sources) {
      const card =
        source.kind === "waste"
          ? current.waste[current.waste.length - 1]
          : source.kind === "tableau"
            ? current.tableau[source.col][source.from]?.card
            : undefined;
      if (!card || !isSafeKlondikeFoundationCard(current, card)) continue;
      moved = applyKlondikeMove(current, source, { kind: "foundation", suit: card.suit });
      if (moved) break;
    }
    if (!moved) return current;
    current = moved;
  }
}

/** 選んだカード1枚を組札へ送れるならその結果（ダブルタップ用） */
export function sendToFoundationKlondike(
  state: KlondikeState,
  source: KlondikeSource
): KlondikeState | null {
  const moving = getMovingCards(state, source);
  if (moving.length !== 1) return null;
  return applyKlondikeMove(state, source, { kind: "foundation", suit: moving[0].card.suit });
}

/** 山札・捨て札が空で、場札がすべて表向きなら、あとは組札へ送るだけで必ず完成する */
export function klondikeCanAutoComplete(state: KlondikeState): boolean {
  if (klondikeWon(state)) return false;
  if (state.stock.length || state.waste.length) return false;
  return state.tableau.every((col) => col.every((c) => c.faceUp));
}

/** 組札へ置ける場札を1枚だけ送る（自動仕上げの1コマ）。送れなければ null */
export function autoCompleteStepKlondike(state: KlondikeState): KlondikeState | null {
  // 小さい数字から送ると、ほかの列のカードを塞がない
  let best: { col: number; value: number } | null = null;
  for (let col = 0; col < 7; col++) {
    const column = state.tableau[col];
    if (!column.length) continue;
    const card = column[column.length - 1].card;
    const pile = state.foundations[card.suit];
    const top = pile.length ? pile[pile.length - 1] : null;
    if (!canPlaceKlondikeFoundation(top, card)) continue;
    const value = rankValue(card.rank);
    if (!best || value < best.value) best = { col, value };
  }
  if (!best) return null;
  const column = state.tableau[best.col];
  return sendToFoundationKlondike(state, { kind: "tableau", col: best.col, from: column.length - 1 });
}

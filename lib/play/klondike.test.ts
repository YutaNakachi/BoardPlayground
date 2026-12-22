import assert from "node:assert/strict";
import type { PlayingCard, Rank, Suit } from "./cards";
import {
  applyKlondikeMove,
  autoCompleteStepKlondike,
  autoFoundationKlondike,
  drawKlondike,
  initialKlondike,
  klondikeCanAutoComplete,
  klondikeWon,
  sendToFoundationKlondike,
  type KlondikeDrawCount,
  type KlondikeState,
} from "./klondike";

const RANKS: Rank[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

function card(suit: Suit, rank: Rank): PlayingCard {
  return { id: `${suit}-${rank}`, suit, rank };
}

function emptyState(drawCount: KlondikeDrawCount, extra: Partial<KlondikeState> = {}): KlondikeState {
  return {
    tableau: Array.from({ length: 7 }, () => []),
    foundations: { spade: [], heart: [], diamond: [], club: [] },
    stock: [],
    waste: [],
    drawCount,
    ...extra,
  };
}

const ids = (cards: PlayingCard[]) => cards.map((c) => c.id);

// 初期配置：既定は1枚めくり、指定すれば3枚めくり
{
  const s1 = initialKlondike();
  assert.equal(s1.drawCount, 1);
  assert.equal(s1.stock.length, 24);
  assert.equal(initialKlondike(3).drawCount, 3);
}

// 1枚めくり（回帰）：山札の一番上を1枚だけ捨て札へ
{
  const stock = [card("spade", "2"), card("heart", "3"), card("club", "4")];
  const s = drawKlondike(emptyState(1, { stock }));
  assert.deepEqual(ids(s.stock), ["spade-2", "heart-3"]);
  assert.deepEqual(ids(s.waste), ["club-4"]);
}

// 3枚めくり：上から3枚をめくった順に積み、3枚目が捨て札の一番上になる
{
  const stock = [card("spade", "2"), card("heart", "3"), card("club", "4"), card("diamond", "5"), card("spade", "6")];
  const s = drawKlondike(emptyState(3, { stock }));
  assert.deepEqual(ids(s.stock), ["spade-2", "heart-3"]);
  assert.deepEqual(ids(s.waste), ["spade-6", "diamond-5", "club-4"]);

  // 残り2枚ならある分だけ
  const s2 = drawKlondike(s);
  assert.equal(s2.stock.length, 0);
  assert.deepEqual(ids(s2.waste), ["spade-6", "diamond-5", "club-4", "heart-3", "spade-2"]);

  // 山札が空なら捨て札を裏返して戻す。もう一度めくると最初と同じ順に出る
  const s3 = drawKlondike(s2);
  assert.equal(s3.waste.length, 0);
  assert.deepEqual(ids(s3.stock), ids(stock));
  assert.deepEqual(ids(drawKlondike(s3).waste), ids(s.waste));
}

// 残り1枚
{
  const s = drawKlondike(emptyState(3, { stock: [card("heart", "9")], waste: [card("club", "2")] }));
  assert.equal(s.stock.length, 0);
  assert.deepEqual(ids(s.waste), ["club-2", "heart-9"]);
}

// 引数で枚数を上書きできる
{
  const stock = [card("spade", "2"), card("heart", "3"), card("club", "4")];
  assert.equal(drawKlondike(emptyState(1, { stock }), 3).waste.length, 3);
  assert.equal(drawKlondike(emptyState(3, { stock }), 1).waste.length, 1);
}

// 山札も捨て札も空ならそのまま
{
  const s = emptyState(3);
  assert.equal(drawKlondike(s), s);
}

// 使えるのは捨て札の一番上だけ
{
  const tableau = Array.from({ length: 7 }, () => [] as KlondikeState["tableau"][number]);
  tableau[0].push({ card: card("spade", "8"), faceUp: true });
  const s = drawKlondike(
    emptyState(3, { tableau, stock: [card("heart", "A"), card("club", "5"), card("heart", "7")] })
  );
  // 捨て札は ♥7, ♣5, ♥A の順。一番上は ♥A で、♠8 に置ける ♥7 は下に隠れている
  assert.deepEqual(ids(s.waste), ["heart-7", "club-5", "heart-A"]);
  assert.equal(applyKlondikeMove(s, { kind: "waste" }, { kind: "tableau", col: 0 }), null);
  const sent = sendToFoundationKlondike(s, { kind: "waste" });
  assert.ok(sent);
  assert.deepEqual(ids(sent.waste), ["heart-7", "club-5"]);
  assert.equal(sent.drawCount, 3, "移動後もめくり方を保つ");
  // ♣5 が一番上になり、♥7 はまだ使えない
  assert.equal(applyKlondikeMove(sent, { kind: "waste" }, { kind: "tableau", col: 0 }), null);
}

// 空の組札には、その枠と同じマークの A だけ置ける
{
  const tableau = Array.from({ length: 7 }, () => [] as KlondikeState["tableau"][number]);
  tableau[0].push({ card: card("club", "A"), faceUp: true });
  const s = emptyState(1, { tableau, waste: [card("heart", "A")] });
  const fromWaste = { kind: "waste" } as const;
  const fromCol = { kind: "tableau", col: 0, from: 0 } as const;
  for (const suit of ["spade", "diamond", "club"] as Suit[]) {
    assert.equal(applyKlondikeMove(s, fromWaste, { kind: "foundation", suit }), null, `♥A を ${suit} に置けない`);
  }
  for (const suit of ["spade", "heart", "diamond"] as Suit[]) {
    assert.equal(applyKlondikeMove(s, fromCol, { kind: "foundation", suit }), null, `♣A を ${suit} に置けない`);
  }
  assert.deepEqual(ids(applyKlondikeMove(s, fromWaste, { kind: "foundation", suit: "heart" })!.foundations.heart), ["heart-A"]);
  assert.deepEqual(ids(applyKlondikeMove(s, fromCol, { kind: "foundation", suit: "club" })!.foundations.club), ["club-A"]);

  // ダブルタップ（組札へ送る）は自分のマークの枠へ入る
  assert.deepEqual(ids(sendToFoundationKlondike(s, fromWaste)!.foundations.heart), ["heart-A"]);
  assert.deepEqual(ids(sendToFoundationKlondike(s, fromCol)!.foundations.club), ["club-A"]);

  // 自動で組札へ送る処理も、それぞれのマークの枠へ入る
  const auto = autoFoundationKlondike(s);
  assert.deepEqual(ids(auto.foundations.heart), ["heart-A"]);
  assert.deepEqual(ids(auto.foundations.club), ["club-A"]);
  assert.equal(auto.foundations.spade.length + auto.foundations.diamond.length, 0);

  // 2 以降も別マークの枠には置けない
  const s2 = emptyState(1, {
    foundations: { spade: [card("spade", "A")], heart: [card("heart", "A")], diamond: [], club: [] },
    waste: [card("heart", "2")],
  });
  assert.equal(applyKlondikeMove(s2, fromWaste, { kind: "foundation", suit: "spade" }), null);
  assert.ok(applyKlondikeMove(s2, fromWaste, { kind: "foundation", suit: "heart" }));
}

// 山札をめくったあとの自動送りで52枚そろえば、その時点でクリア（1枚・3枚とも）
{
  const sorted = RANKS.flatMap((rank) => (["spade", "heart", "diamond", "club"] as Suit[]).map((suit) => card(suit, rank)));
  const tableauPart: PlayingCard[] = [];
  let k = 0;
  for (let col = 0; col < 7; col++) {
    tableauPart.push(...sorted.slice(k, k + col + 1).reverse());
    k += col + 1;
  }
  const rest = sorted.slice(28);
  const stockFor = (n: KlondikeDrawCount) => {
    const groups: PlayingCard[][] = [];
    for (let i = 0; i < rest.length; i += n) groups.push(rest.slice(i, i + n));
    return groups.reverse().flat();
  };
  for (const n of [1, 3] as KlondikeDrawCount[]) {
    let s = autoFoundationKlondike(initialKlondike(n, [...tableauPart, ...stockFor(n)]));
    assert.ok(s.tableau.every((c) => c.length === 0), `${n}枚: 最初の自動送りで場札が空になる`);
    assert.equal(s.stock.length, 24);
    let taps = 0;
    while (s.stock.length) {
      assert.ok(!klondikeWon(s), `${n}枚: 最後のめくりの前は未クリア`);
      s = autoFoundationKlondike(drawKlondike(s));
      taps++;
    }
    assert.equal(taps, 24 / n);
    assert.ok(klondikeWon(s), `${n}枚: 最後のめくりでクリア`);
    assert.ok(!klondikeCanAutoComplete(s), "クリア済みなので自動仕上げは出ない");
  }
}

// 自動仕上げとクリア判定は3枚めくりでも同じ
{
  const suits: Suit[] = ["spade", "heart", "diamond", "club"];
  const foundations = Object.fromEntries(
    suits.map((suit) => [suit, RANKS.slice(0, 12).map((r) => card(suit, r))])
  ) as Record<Suit, PlayingCard[]>;
  const tableau = Array.from({ length: 7 }, () => [] as KlondikeState["tableau"][number]);
  suits.forEach((suit, i) => tableau[i].push({ card: card(suit, "K"), faceUp: true }));
  let s: KlondikeState = emptyState(3, { foundations, tableau });
  assert.ok(klondikeCanAutoComplete(s));
  for (let i = 0; i < 4; i++) {
    const next = autoCompleteStepKlondike(s);
    assert.ok(next);
    s = next;
  }
  assert.ok(klondikeWon(s));
  assert.equal(s.drawCount, 3);

  // 捨て札が残っていれば自動仕上げは出ない
  assert.ok(!klondikeCanAutoComplete(emptyState(3, { foundations, tableau, waste: [card("spade", "K")] })));
}

console.log("klondike: ok");

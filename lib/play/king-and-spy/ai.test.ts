import assert from "node:assert/strict";
import { makeHandForRole, winningFaction, pointsForWinningSide } from "./rules";
import {
  chooseKingAndSpyCard,
  createKingAndSpyCpuMemory,
  equilibrium,
  estimateOpponentSpecial,
  rememberTrick,
  type KingAndSpyCpuMemory,
  type Role,
} from "./ai";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import type { KingAndSpyCard } from "./types";

// 均衡: 手札 n 枚なら双方とも切り札を 1/n で出す。キング側の期待値は 1枚 −2、2枚 −0.5、5枚 0.4。
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
for (let n = 1; n <= 5; n++) {
  close(equilibrium(n).king, 1 / n);
  close(equilibrium(n).spy, 1 / n);
}
close(equilibrium(1).value, -2);
close(equilibrium(2).value, -0.5);
close(equilibrium(5).value, 0.4);

// 決まった乱数列で再現できるようにする
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// 手札は自分の役の切り札＋市民だけ。どの難易度でも手札の札を返し、1枚なら必ずそれを出す。
for (const difficulty of ["easy", "normal", "hard"] as CpuDifficulty[]) {
  for (const role of ["king", "spy"] as Role[]) {
    const hand = makeHandForRole(role);
    const card = chooseKingAndSpyCard(hand, role, difficulty, createKingAndSpyCpuMemory(), seeded(1));
    assert.ok(card && hand.some((held) => held.id === card.id));
    const last = hand.filter((held) => held.kind !== "citizen");
    assert.equal(chooseKingAndSpyCard(last, role, difficulty, createKingAndSpyCpuMemory())?.id, last[0]!.id);
  }
}
assert.equal(chooseKingAndSpyCard([], "king", "hard", createKingAndSpyCpuMemory()), null);

// 1回の決着（市民同士は続行）を最後まで回し、キング側から見た得点差を返す。
type Picker = (hand: KingAndSpyCard[], role: Role) => KingAndSpyCard;
function playRound(king: Picker, spy: Picker, onTrick?: (n: number, k: KingAndSpyCard, s: KingAndSpyCard) => void) {
  let kingHand = makeHandForRole("king");
  let spyHand = makeHandForRole("spy");
  for (;;) {
    const n = kingHand.length;
    const k = king(kingHand, "king");
    const s = spy(spyHand, "spy");
    onTrick?.(n, k, s);
    kingHand = kingHand.filter((card) => card.id !== k.id);
    spyHand = spyHand.filter((card) => card.id !== s.id);
    const side = winningFaction(k.kind, s.kind);
    if (side === "tie") continue;
    const points = pointsForWinningSide(side);
    return side === "king-side" ? points : -points;
  }
}

// 均衡どおり（中級）のキング側は、どんなスパイ相手でも期待値 0.4 前後を取る。
const rand = seeded(7);
const normalKing: Picker = (hand, role) =>
  chooseKingAndSpyCard(hand, role, "normal", createKingAndSpyCpuMemory(), rand)!;
const alwaysEarlySpy: Picker = (hand) => hand.find((c) => c.kind === "spy")!;
const lateSpy: Picker = (hand) => hand.find((c) => (hand.length === 1 ? c.kind === "spy" : c.kind === "citizen"))!;
for (const spy of [alwaysEarlySpy, lateSpy]) {
  let total = 0;
  const rounds = 20000;
  for (let i = 0; i < rounds; i++) total += playRound(normalKing, spy);
  close(Math.round((total / rounds) * 10) / 10, 0.4);
}

// 上級は相手の癖を覚えて付け込む。毎回スパイを初手で出す相手には、キングを温存して市民で勝つ。
function hardAgainst(spy: Picker, rounds: number) {
  let memory: KingAndSpyCpuMemory = createKingAndSpyCpuMemory();
  const r = seeded(11);
  let total = 0;
  for (let i = 0; i < rounds; i++) {
    total += playRound(
      (hand, role) => chooseKingAndSpyCard(hand, role, "hard", memory, r)!,
      spy,
      (n, _k, s) => {
        memory = rememberTrick(memory, "spy", n, s);
      }
    );
  }
  return { average: total / rounds, memory };
}
const exploited = hardAgainst(alwaysEarlySpy, 400);
assert.ok(exploited.average > 0.75, `上級が癖に付け込めていない: ${exploited.average}`);
assert.ok(estimateOpponentSpecial(exploited.memory, "spy", 5) > 0.95);

// 癖のない相手（均衡どおり）には大きく負け越さない
const balanced = hardAgainst((hand, role) => chooseKingAndSpyCard(hand, role, "normal", createKingAndSpyCpuMemory(), rand)!, 4000);
assert.ok(balanced.average > 0.25, `均衡相手に崩れた: ${balanced.average}`);

// 初級は切り札を温存する癖があり、終盤に切り札を合わせるスパイに負け越す
const r2 = seeded(3);
let easyTotal = 0;
const lateCatcher: Picker = (hand) => hand.find((c) => (hand.length <= 2 ? c.kind === "spy" : c.kind === "citizen"))!;
for (let i = 0; i < 4000; i++) {
  easyTotal += playRound((hand, role) => chooseKingAndSpyCard(hand, role, "easy", createKingAndSpyCpuMemory(), r2)!, lateCatcher);
}
assert.ok(easyTotal / 4000 < 0, `初級が読まれても負け越さない: ${easyTotal / 4000}`);

console.log("king-and-spy ai ok");

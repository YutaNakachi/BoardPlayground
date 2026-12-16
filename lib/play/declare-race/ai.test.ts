import assert from "node:assert/strict";
import { RACE_GOAL, createRace, declareMove, judge, nextTurn, moverOf, type RaceState } from "../declare-race";
import { chooseRaceDeclaration, chooseRaceJudgement, lieChance, publicHandView } from "./ai";

function seeded(seed: number) {
  let x = seed;
  return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
}

// 表になったカードは候補から消え、信じた宣言は正直なら使ったカードとみなす
{
  let s = createRace(0);
  s = judge(declareMove(s, 6, 6)!, "doubt")!;
  s = nextTurn(s)!;
  s = nextTurn(judge(declareMove(s, 1, 1)!, "believe")!)!;
  s = nextTurn(judge(declareMove(s, 5, 5)!, "believe")!)!;
  const view = publicHandView(s, 0);
  assert.deepEqual(view.unrevealed, [1, 2, 3, 4, 5]);
  assert.deepEqual(view.likely, [1, 2, 3, 4]);
  assert.equal(lieChance(view, 6), 1);
  assert.ok(lieChance(view, 5) > lieChance(view, 4));
  assert.equal(lieChance(view, 1), 0);
}

// 信じると相手がゴールする宣言は、上級なら疑う
{
  const base: RaceState = { ...createRace(0), positions: [RACE_GOAL - 3, 5] };
  const s = declareMove(base, 1, 4)!;
  for (let i = 0; i < 20; i++) assert.equal(chooseRaceJudgement(s, "hard", seeded(i)), "doubt");
}

// CPU 同士で最後まで遊べ、宣言はいつも合法
for (const level of ["easy", "normal", "hard"] as const) {
  const rand = seeded(level.length);
  let s = createRace(0);
  let guard = 0;
  while (s.step !== "over") {
    const d = chooseRaceDeclaration(s, level, rand);
    assert.ok(s.hands[moverOf(s)].includes(d.card));
    s = judge(declareMove(s, d.card, d.declared)!, chooseRaceJudgement(declareMove(s, d.card, d.declared)!, level, rand))!;
    if (s.step === "reveal") s = nextTurn(s)!;
    assert.ok(++guard < 500);
  }
  assert.ok(s.winner === 0 || s.winner === 1);
}

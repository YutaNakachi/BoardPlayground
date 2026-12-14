import assert from "node:assert/strict";
import { createOverheat, endTurn, placeChip, type OverheatState, type PlayerId } from "@/lib/play/overheat-chicken";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { chooseOverheatMove, evaluateOverheatMoves, survival, winChance } from "./ai";

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// 上限は 15〜20 の整数。水位 15 までは必ず耐え、20 を超えると必ず溢れる。
assert.equal(survival(0, 30), 1);
assert.equal(survival(30, 1), 5 / 6);
assert.equal(survival(40, 1), 0);
// 水位 20 で手番が来たら、何を入れても負け
assert.equal(winChance(40, 0), 0);
for (const value of evaluateOverheatMoves({ fill: 20, placed: 0 }).values()) assert.equal(value, 0);
// 1枚目は必ず入れる。3枚入れたら手番を終えるしかない
assert.ok(!evaluateOverheatMoves({ fill: 3, placed: 0 }).has("end"));
assert.deepEqual([...evaluateOverheatMoves({ fill: 3, placed: 3 }).keys()], ["end"]);
for (const difficulty of ["easy", "normal", "hard"] as CpuDifficulty[]) {
  assert.deepEqual(chooseOverheatMove({ fill: 3, placed: 3 }, difficulty), { kind: "end" });
  assert.equal(chooseOverheatMove({ fill: 3, placed: 0 }, difficulty, seeded(1))?.kind, "place");
}

// 最善どうしなら互角。上限の範囲（15〜20）では、x.5 なら小を足し、整数の水位なら手番を渡すのが最善
assert.ok(Math.abs(winChance(0, 0) - 0.5) < 1e-9);
for (let i = 0; i < 20; i++) {
  const random = seeded(100 + i);
  assert.deepEqual(chooseOverheatMove({ fill: 17.5, placed: 0 }, "hard", random), { kind: "place", size: "s" });
  assert.deepEqual(chooseOverheatMove({ fill: 19.5, placed: 1 }, "hard", random), { kind: "place", size: "s" });
  assert.deepEqual(chooseOverheatMove({ fill: 18, placed: 1 }, "hard", random), { kind: "end" });
}

// CPU には水位と枚数だけを渡す（上限は渡さない）。対局を最後まで回して勝敗を数える。
type Picker = (state: OverheatState) => ReturnType<typeof chooseOverheatMove>;
const cpu = (difficulty: CpuDifficulty, random: () => number): Picker => (state) =>
  chooseOverheatMove({ fill: state.fill, placed: state.placed }, difficulty, random);

function play(players: [Picker, Picker], first: PlayerId, random: () => number): PlayerId {
  let state: OverheatState | null = createOverheat(first, { random });
  for (let guard = 0; guard < 200; guard++) {
    const move: ReturnType<Picker> = players[state!.current](state!);
    assert.ok(move, "CPU が手を返さない");
    state = move.kind === "end" ? endTurn(state!) : placeChip(state!, move.size);
    assert.ok(state, `非法手: ${JSON.stringify(move)}`);
    if (state.winner !== null) return state.winner;
  }
  throw new Error("対局が終わらない");
}

function winRate(a: Picker, b: Picker, games: number, seed: number): number {
  const random = seeded(seed);
  let wins = 0;
  for (let i = 0; i < games; i++) {
    const first = (i % 2) as PlayerId;
    if (play([a, b], first, random) === 0) wins++;
  }
  return wins / games;
}

const r = seeded(5);
const hardVsEasy = winRate(cpu("hard", r), cpu("easy", r), 3000, 21);
const hardVsNormal = winRate(cpu("hard", r), cpu("normal", r), 3000, 22);
const normalVsEasy = winRate(cpu("normal", r), cpu("easy", r), 3000, 23);
assert.ok(hardVsEasy > 0.7, `上級 vs 初級 ${hardVsEasy}`);
assert.ok(hardVsNormal > 0.5, `上級 vs 中級 ${hardVsNormal}`);
assert.ok(normalVsEasy > 0.6, `中級 vs 初級 ${normalVsEasy}`);

console.log("overheat-chicken ai ok", { hardVsEasy, hardVsNormal, normalVsEasy, firstMover: winChance(0, 0) });

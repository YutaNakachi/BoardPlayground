import assert from "node:assert/strict";
import { advance, canCall, finished, reveal, startMemory, type MemoryGame } from "@/lib/play/monk-memory";
import { chooseMove, createCpuMemory, rememberTurn } from "./ai";

// 伏せ札を読み取ると失敗する盤で、初手から終局までの判断と記憶を検証。
function publicView(game: MemoryGame): MemoryGame {
  return {
    ...game,
    cards: new Proxy(game.cards, {
      get(cards, key) {
        if (key !== "length") assert.ok(game.open.includes(Number(key)), "伏せ札を参照した");
        return Reflect.get(cards, key);
      },
    }),
  };
}

const board: MemoryGame = {
  ...startMemory(),
  cards: ["松", "桜", "松", "桜", "竹", "竹", "梅", "梅", "月", "月", "雪", "雪", "鶴", "鶴", "藤", "藤", "坊主", "坊主", "坊主", "坊主"],
};
const first = reveal(reveal(board, 0), 1);
const memory = rememberTurn(createCpuMemory(), publicView(first));
const turn = advance(first);
assert.deepEqual(chooseMove(publicView(reveal(turn, 2)), memory, "normal"), { index: 0, calling: false });
const second = reveal(reveal(turn, 2), 3);
const pairs = rememberTurn(memory, publicView(second));
const next = publicView(advance(second));
assert.deepEqual(chooseMove(next, pairs, "easy", () => 0), { index: 0, calling: false });
assert.deepEqual(chooseMove(next, pairs, "normal"), { index: 1, calling: false });
assert.deepEqual(chooseMove(next, pairs, "hard"), { index: 1, calling: false });
assert.deepEqual([...memory.seen.keys()], [0, 1]);

const last = { ...pairs, removed: new Set(Array.from({ length: 12 }, (_, i) => i + 4)) };
assert.deepEqual(chooseMove(next, last, "hard", () => 0), { index: 16, calling: true });
assert.equal(chooseMove({ ...next, calls: [0, 0] }, last, "hard")?.calling, false);

for (const difficulty of ["easy", "normal", "hard"] as const) {
  let game = board;
  let history = createCpuMemory();
  let seed = 42;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; !finished(game) && i < 200; i++) {
    const move = chooseMove(publicView(game), history, difficulty, random);
    assert.ok(move);
    assert.ok(!move.calling || canCall(game));
    assert.ok(game.cards[move.index] && !game.open.includes(move.index));
    game = reveal({ ...game, calling: move.calling }, move.index);
    if (game.outcome) {
      assert.equal(chooseMove(publicView(game), history, difficulty), null);
      history = rememberTurn(history, publicView(game));
      game = advance(game);
      assert.equal(history.monksLeft, game.cards.filter(card => card === "坊主").length);
    }
  }
  assert.ok(finished(game));
  assert.equal(chooseMove(publicView(game), history, difficulty), null);
}

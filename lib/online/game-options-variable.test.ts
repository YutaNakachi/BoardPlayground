import { mergeGameOptions, validateGameOptions } from "./game-options";

function assert(cond: unknown, message: string) {
  if (!cond) throw new Error(message);
}

const base = { playerCount: 4 as const };
const firstPlayerOf = (o: unknown) => (o as { firstPlayer?: number } | null)?.firstPlayer;

assert(
  firstPlayerOf(validateGameOptions("ludo", { ...base, firstPlayer: 2 })) === 2,
  "ludo stores firstPlayer 2"
);
assert(
  validateGameOptions("ludo", { ...base, firstPlayer: 5 }) === null,
  "ludo rejects firstPlayer 5"
);
assert(
  firstPlayerOf(mergeGameOptions("ludo", base, { firstPlayer: 3 })) === 3,
  "rematch merge firstPlayer 3"
);

console.log("game-options-variable.test.ts: ok");

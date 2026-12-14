import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { role, type Card, type MemoryGame } from "@/lib/play/monk-memory";

export type CpuMemory = {
  seen: ReadonlyMap<number, Card>;
  removed: ReadonlySet<number>;
  monksLeft: number;
};

export function createCpuMemory(): CpuMemory {
  return { seen: new Map(), removed: new Set(), monksLeft: 4 };
}

/** 両者の手番が終わるごとに、表になった札だけを記録する。 */
export function rememberTurn(memory: CpuMemory, game: MemoryGame): CpuMemory {
  if (!game.outcome) return memory;
  const seen = new Map(memory.seen);
  const removed = new Set(memory.removed);
  let monksLeft = memory.monksLeft;
  for (const i of game.open) {
    const card = game.cards[i];
    if (!card || removed.has(i)) continue;
    seen.delete(i); // 再度見た札は記憶の末尾（最新）へ
    if (game.outcome.remove.includes(i)) {
      removed.add(i);
      if (card === "坊主") monksLeft--;
    } else {
      seen.set(i, card);
    }
  }
  return { seen, removed, monksLeft };
}

const capacity = { easy: 2, normal: 6, hard: Infinity };

/** 伏せ札の中身は参照せず、取り除いた位置と公開された紋から候補を絞る。 */
export function chooseMove(
  game: MemoryGame,
  memory: CpuMemory,
  difficulty: CpuDifficulty,
  random = Math.random,
): { index: number; calling: boolean } | null {
  const remaining = game.cards.length - memory.removed.size;
  if (game.outcome || remaining <= memory.monksLeft) return null;

  const known = new Map([...memory.seen].slice(-capacity[difficulty]));
  const available = Array.from({ length: game.cards.length }, (_, i) => i)
    .filter(i => !memory.removed.has(i) && !game.open.includes(i));
  const unknown = available.filter(i => !known.has(i));
  const first = game.open[0];
  if (first !== undefined) {
    const match = available.find(i => known.get(i) === game.cards[first]);
    if (match !== undefined) return { index: match, calling: false };
  } else {
    // 未知の札がすべて坊主なら、最後のペアを取る前に宣言で得点する。
    const canCall = game.calls[game.player] > 0 && memory.monksLeft > 0;
    const chance = unknown.length ? memory.monksLeft / unknown.length : 0;
    const pickUnknown = () => unknown[Math.floor(random() * unknown.length)];
    if (canCall && chance === 1) return { index: pickUnknown(), calling: true };

    const pairs = available.filter(i => known.has(i) &&
      available.some(j => i !== j && known.get(j) === known.get(i)));
    if (pairs.length) {
      const princess = pairs.find(i => role(known.get(i)!) === "姫");
      return { index: princess ?? pairs[0], calling: false };
    }

    // 得点が高いほど普通に坊主を引いたときの損失が大きい。
    const threshold = difficulty === "hard" && game.scores[game.player] >= 4 ? 1 / 3 : 1 / 2;
    if (canCall && chance >= threshold) return { index: pickUnknown(), calling: true };
  }

  const choices = unknown.length ? unknown : available;
  return { index: choices[Math.floor(random() * choices.length)], calling: false };
}

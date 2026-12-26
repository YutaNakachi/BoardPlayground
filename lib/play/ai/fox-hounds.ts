import { pickRandom } from "@/lib/play/cpu/random";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  applyFoxHoundsMove,
  foxHoundsMoves,
  foxHoundsWinner,
  type FoxHoundsMove,
  type FoxHoundsState,
  type Player,
} from "@/lib/play/fox-hounds";

/**
 * 局面は最初からたどって約2万通りしかないので、最後まで読み切る。
 * 最善なら猟犬の必勝。ウサギは負けると決まっていても、猟犬が間違えやすい手を選ぶ。
 */
type Outcome = {
  /** 両者が最善を尽くしたときの勝者 */
  winner: Player;
  /** 決着までの手数（勝つ側は最短、負ける側は最長を選ぶ） */
  plies: number;
  /** 猟犬がでたらめに動いたときに、猟犬が勝つ割合 */
  houndLuck: number;
};

/** 最善ではなく、適当な手を選ぶ割合 */
const MISTAKE_RATE: Record<CpuDifficulty, number> = { easy: 0.7, normal: 0.2, hard: 0 };

const outcomes = new Map<string, Outcome>();

export function solveFoxHounds(state: FoxHoundsState): Outcome {
  const key = `${state.board.map((piece) => piece ?? "-").join("")}${state.current}${state.stallTurns}`;
  const known = outcomes.get(key);
  if (known) return known;

  const { current } = state;
  const ended = foxHoundsWinner(state, current);
  let outcome: Outcome;
  if (ended) {
    outcome = { winner: ended.winner, plies: 0, houndLuck: ended.winner === 0 ? 1 : 0 };
  } else {
    const next = nextStates(state).map(({ after }) => solveFoxHounds(after));
    const wins = next.filter(({ winner }) => winner === current);
    const lucks = next.map(({ houndLuck }) => houndLuck);
    outcome = {
      winner: wins.length > 0 ? current : current === 0 ? 1 : 0,
      plies: 1 + (wins.length > 0 ? Math.min(...wins.map(({ plies }) => plies)) : Math.max(...next.map(({ plies }) => plies))),
      houndLuck: current === 1 ? Math.min(...lucks) : lucks.reduce((sum, luck) => sum + luck, 0) / lucks.length,
    };
  }
  outcomes.set(key, outcome);
  return outcome;
}

function nextStates(state: FoxHoundsState): { move: FoxHoundsMove; after: FoxHoundsState }[] {
  return foxHoundsMoves(state, state.current).flatMap((move) => {
    const after = applyFoxHoundsMove(state, move.from, move.to);
    return after ? [{ move, after }] : [];
  });
}

export function chooseFoxHoundsMove(
  state: FoxHoundsState,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): FoxHoundsMove | null {
  if (state.current !== cpuPlayer) return null;
  const options = nextStates(state).map(({ move, after }) => ({ move, outcome: solveFoxHounds(after) }));
  if (options.length === 0) return null;

  const wins = options.filter(({ outcome }) => outcome.winner === cpuPlayer);
  const finishing = wins.find(({ outcome }) => outcome.plies === 0);
  if (finishing) return finishing.move;

  if (Math.random() < MISTAKE_RATE[difficulty]) {
    // 「普通」は、次にすぐ負ける手だけは避ける
    const safe = options.filter(({ outcome }) => outcome.winner === cpuPlayer || outcome.plies > 1);
    return pickRandom(difficulty === "normal" && safe.length > 0 ? safe : options)?.move ?? null;
  }

  const score = ({ outcome }: (typeof options)[number]) => {
    if (outcome.winner === cpuPlayer) return 1000 - outcome.plies;
    return cpuPlayer === 0 ? outcome.plies : 1 - outcome.houndLuck;
  };
  const best = Math.max(...options.map(score));
  return pickRandom(options.filter((option) => score(option) === best))?.move ?? null;
}

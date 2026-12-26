import { pickRandom } from "@/lib/play/cpu/random";
import { searchBestMove, type SearchGame } from "@/lib/play/cpu/search";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  allDotsBoxesEdges,
  edgeKey,
  type DotsBoxesState,
  type Edge,
  type Player,
} from "@/lib/play/dots-and-boxes";

/** 線と箱を番号で表した盤。先読みで何度も調べるため、文字列のキーを使わない */
type Grid = {
  /** 線ごとの、となりの箱（1つか2つ） */
  boxesOf: number[][];
  /** 箱ごとの、まわりの4本の線 */
  edgesOf: number[][];
};

type Position = {
  grid: Grid;
  drawn: Uint8Array;
  /** 箱ごとの、引かれた線の数 */
  sides: Uint8Array;
  scores: [number, number];
  player: Player;
};

function positionFrom(state: DotsBoxesState, edges: Edge[]): Position {
  const { rows, cols } = state;
  const index = new Map(edges.map((edge, i) => [edgeKey(edge), i]));
  const edgesOf: number[][] = [];
  const boxesOf: number[][] = edges.map(() => []);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const around = [`h:${row}:${col}`, `h:${row + 1}:${col}`, `v:${row}:${col}`, `v:${row}:${col + 1}`]
        .map((key) => index.get(key)!);
      for (const edge of around) boxesOf[edge]!.push(edgesOf.length);
      edgesOf.push(around);
    }
  }
  const drawn = Uint8Array.from(edges, (edge) =>
    state.edgeOwners[edgeKey(edge)] === undefined ? 0 : 1
  );
  const sides = Uint8Array.from(edgesOf, (around) => around.filter((edge) => drawn[edge]).length);
  return { grid: { boxesOf, edgesOf }, drawn, sides, scores: [...state.scores], player: state.current };
}

function draw(position: Position, line: readonly number[]): Position {
  const next: Position = {
    ...position,
    drawn: position.drawn.slice(),
    sides: position.sides.slice(),
    scores: [...position.scores],
  };
  for (const edge of line) {
    next.drawn[edge] = 1;
    let took = 0;
    for (const box of next.grid.boxesOf[edge]!) {
      next.sides[box]! += 1;
      if (next.sides[box] === 4) took += 1;
    }
    if (took > 0) next.scores[next.player] += took;
    else next.player = next.player === 0 ? 1 : 0;
  }
  return next;
}

const freeEdges = ({ grid, drawn }: Position, box: number) =>
  grid.edgesOf[box]!.filter((edge) => !drawn[edge]);

type Run = {
  /** 続けて箱を取れる線 */
  edges: number[];
  /** 両端から取れる（輪になっていた）列 */
  closed: boolean;
  /** 列の先の、まだ引かれていない線 */
  exit: number | null;
};

/** あと1本で取れる箱から、続けて取れる列をたどる */
function runFrom(position: Position, start: number): Run {
  const { grid, sides } = position;
  const edges: number[] = [];
  let box = start;
  let edge = freeEdges(position, box)[0]!;
  for (;;) {
    edges.push(edge);
    const next = grid.boxesOf[edge]!.find((b) => b !== box);
    if (next === undefined) return { edges, closed: false, exit: null };
    if (sides[next] === 3) return { edges, closed: true, exit: null };
    if (sides[next]! < 2) return { edges, closed: false, exit: null };
    const onward = freeEdges(position, next).find((e) => e !== edge)!;
    const after = grid.boxesOf[onward]!.find((b) => b !== next);
    box = next;
    edge = onward;
    if (after === undefined || sides[after]! < 2) {
      edges.push(edge);
      return { edges, closed: false, exit: edge };
    }
  }
}

/** 取れる箱をすべて取る手順と、最後の2箱（輪なら4箱）をわざと残して番を渡す手順 */
function capturingLines(position: Position): number[][] {
  const line: number[] = [];
  let now = position;
  let handover: number[] | null = null;
  for (;;) {
    const runs = [...now.sides.keys()]
      .filter((box) => now.sides[box] === 3)
      .map((box) => runFrom(now, box))
      // 残して渡せる長い列を最後に回す
      .sort((a, b) => a.edges.length - b.edges.length);
    const run = runs[0];
    if (!run) break;
    const rest = runs.length - (run.closed ? 1 : 0) - 1;
    if (rest === 0 && !handover) {
      if (!run.closed && run.edges.length === 2) handover = [...line, run.edges[1]!];
      if (run.closed && run.edges.length === 3) handover = [...line, run.edges[1]!];
    }
    line.push(run.edges[0]!);
    now = draw(now, [run.edges[0]!]);
  }
  return handover ? [line, handover] : [line];
}

/** 相手に箱を渡さない線 */
function safeEdges({ grid, drawn, sides }: Position): number[] {
  return [...drawn.keys()].filter(
    (edge) => !drawn[edge] && grid.boxesOf[edge]!.every((box) => sides[box]! < 2)
  );
}

/** 相手に渡すことになる線を、つながった箱の列ごとに1本ずつ。渡す箱が少ない順 */
function openings(position: Position): { edge: number; gives: number }[] {
  const { grid, drawn, sides } = position;
  const seen = new Set<number>();
  const found: { edge: number; gives: number }[] = [];
  for (let start = 0; start < sides.length; start++) {
    if (sides[start] !== 2 || seen.has(start)) continue;
    const boxes = [start];
    seen.add(start);
    let inside: number | null = null;
    for (let i = 0; i < boxes.length; i++) {
      for (const edge of freeEdges(position, boxes[i]!)) {
        const next = grid.boxesOf[edge]!.find((box) => box !== boxes[i]);
        if (next === undefined || sides[next] !== 2) continue;
        inside = edge;
        if (seen.has(next)) continue;
        seen.add(next);
        boxes.push(next);
      }
    }
    // 2箱の列は真ん中に引くと、相手は「残して渡す」ができない
    const edge =
      boxes.length === 2 && inside !== null
        ? inside
        : [...drawn.keys()].find((e) => !drawn[e] && grid.boxesOf[e]!.includes(start))!;
    found.push({ edge, gives: boxes.length });
  }
  return found.sort((a, b) => a.gives - b.gives);
}

const canCapture = ({ sides }: Position) => sides.includes(3);

const GAME: SearchGame<Position, number[]> = {
  player: (position) => position.player,
  moves: (position) =>
    canCapture(position)
      ? capturingLines(position)
      : [...safeEdges(position), ...openings(position).map(({ edge }) => edge)].map((edge) => [edge]),
  apply: draw,
  winner: ({ scores, sides }) => {
    if (scores[0] * 2 > sides.length) return 0;
    if (scores[1] * 2 > sides.length) return 1;
    return scores[0] + scores[1] === sides.length ? "draw" : null;
  },
  evaluate: ({ scores }, me) => (scores[me] - scores[me === 0 ? 1 : 0]) * 100,
  unsettled: canCapture,
};

function chooseEdge(position: Position, difficulty: CpuDifficulty): number | null {
  if (difficulty === "hard") {
    return searchBestMove(GAME, position, { depth: 40, ms: 600 })?.[0] ?? null;
  }
  if (canCapture(position)) return capturingLines(position)[0]![0]!;
  // 初級は、相手に箱を渡す線もうっかり引く
  if (difficulty === "easy" && Math.random() < 0.4) {
    return pickRandom([...position.drawn.keys()].filter((edge) => !position.drawn[edge]));
  }
  return pickRandom(safeEdges(position)) ?? openings(position)[0]?.edge ?? null;
}

export function chooseDotsBoxesMove(
  state: DotsBoxesState,
  difficulty: CpuDifficulty,
  cpuPlayer: Player
): Edge | null {
  if (state.over || state.current !== cpuPlayer) return null;
  const edges = allDotsBoxesEdges(state);
  const edge = chooseEdge(positionFrom(state, edges), difficulty);
  return edge === null ? null : edges[edge]!;
}

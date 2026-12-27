"use client";

import { useState } from "react";
import { selectableClass } from "@/lib/chip-styles";
import { nimXor, takeNim } from "@/lib/play/nim";

const questions = [
  { heaps: [3, 5, 0], moves: [[0, 2], [1, 2], [1, 5]] },
  { heaps: [3, 5, 4], moves: [[2, 2], [1, 1], [0, 2]] },
  { heaps: [3, 5, 2], moves: [[1, 4], [0, 1], [1, 2]] },
];

export function NimPractice() {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const { heaps, moves } = questions[index];
  const move = choice === null ? null : moves[choice];
  const result = move && takeNim(heaps, move[0], move[1]);
  const odd = result ? [4, 2, 1].filter((n) => nimXor(result) & n) : [];

  return (
    <div className="space-y-4 rounded-2xl border border-surface-border bg-surface-raised p-4">
      <p className="font-bold" aria-live="polite">
        第{index + 1}問　{heaps.join("・")} からどう取る？
      </p>
      <div aria-hidden="true" className="space-y-2">
        {heaps.map((count, i) => (
          <div className="flex items-center gap-2" key={i}>
            <span className="w-10 text-sm tabular-nums">{count}個</span>
            {Array.from({ length: count }, (_, j) => (
              <span key={j} className={`size-5 rounded-full ${
                result && j >= result[i] ? "border-2 border-dashed border-fg-subtle" : "bg-accent"
              }`} />
            ))}
          </div>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {moves.map(([heap, count], i) => (
          <button key={i} type="button" aria-pressed={choice === i}
            className={`min-h-11 rounded-lg px-2 text-sm ${selectableClass(choice === i)}`}
            onClick={() => setChoice(i)}>
            {heaps[heap]}個の山から{count}個取る
          </button>
        ))}
      </div>
      <p role="status" className="min-h-14 leading-7">
        {result && (odd.length
          ? `残りは${result.join("・")}。「${odd.join("」「")}」の列が奇数です。別の手を試してみましょう。`
          : `正解！ 残りは${result.join("・")}。どの列も偶数です。`)}
      </p>
      <button type="button" className="btn-secondary btn-md min-h-11"
        onClick={() => {
          setChoice(null);
          setIndex((index + 1) % questions.length);
        }}>
        {index === questions.length - 1 ? "第1問に戻る" : "次の問題へ"}
      </button>
    </div>
  );
}

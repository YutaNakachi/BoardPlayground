"use client";

import { useState } from "react";

/**
 * 盤面配列の前回描画との差分から「直前に置かれた（空→埋まった）マス」を求める。
 * 表示専用（最終手ハイライト・ポップイン）で、ゲーム状態は変更しない。
 * cells は数値・null などのプリミティブ配列を渡す（オブジェクトだと毎回差分ありになる）。
 *
 * - 新しく埋まったマスがなければ前回の値を保つ（パスやめくりだけの更新）
 * - 盤が丸ごと空に戻った、または多くのマスが一度に空いたら（リセット）空にする
 */
export function useLastPlaced<T>(
  cells: readonly T[],
  isEmpty: (cell: T) => boolean
): ReadonlySet<number> {
  const [prev, setPrev] = useState<readonly T[]>(cells);
  const [last, setLast] = useState<ReadonlySet<number>>(() => new Set());

  // 同じ内容の新しい配列（オンライン同期の再生成など）では state を更新しない（無限再描画防止）
  const changed =
    prev !== cells &&
    (prev.length !== cells.length || cells.some((cell, i) => !Object.is(cell, prev[i])));

  if (changed) {
    const placed = new Set<number>();
    let emptied = 0;
    const sameShape = prev.length === cells.length;
    if (sameShape) {
      for (let i = 0; i < cells.length; i++) {
        const wasEmpty = isEmpty(prev[i]!);
        const nowEmpty = isEmpty(cells[i]!);
        if (wasEmpty && !nowEmpty) placed.add(i);
        if (!wasEmpty && nowEmpty) emptied++;
      }
    }
    const looksLikeReset =
      !sameShape || emptied > Math.max(4, cells.length / 4) || cells.every(isEmpty);
    setPrev(cells);
    if (looksLikeReset) {
      setLast(new Set());
    } else if (placed.size > 0) {
      setLast(placed);
    }
  }

  return last;
}

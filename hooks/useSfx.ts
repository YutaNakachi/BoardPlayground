"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  getServerSfxEnabled,
  getSfxEnabled,
  installSfxUnlock,
  playSfx,
  primeSfx,
  setSfxEnabled,
  subscribeSfxEnabled,
  suspendSfx,
  type SfxId,
} from "@/lib/sfx";

/** 効果音 ON/OFF（localStorage に保存。既定 ON） */
export function useSfxEnabled(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(subscribeSfxEnabled, getSfxEnabled, getServerSfxEnabled);
  const set = useCallback((next: boolean) => {
    setSfxEnabled(next);
    if (next) primeSfx();
    else suspendSfx();
  }, []);
  return [enabled, set];
}

/** 最初のユーザー操作で AudioContext を用意する（プレイ画面で 1 回呼ぶ） */
export function useSfxUnlock(): void {
  useEffect(() => {
    installSfxUnlock();
  }, []);
}

/**
 * key が前回の値から変わったときだけ effect を実行する
 * （初回描画・StrictMode の effect 再実行では鳴らさない）。
 * 盤面差分の演出（*Fx の seq など）に合わせて効果音を鳴らすのに使う。
 * 変わった先が null / undefined のときは何もしない。
 */
export function useSfxOnChange<K>(
  key: K,
  effect: (key: NonNullable<K>, prev: K) => void
): void {
  const prevRef = useRef<K>(key);
  const effectRef = useRef(effect);
  useEffect(() => {
    effectRef.current = effect;
  });
  useEffect(() => {
    const prev = prevRef.current;
    if (Object.is(prev, key)) return;
    prevRef.current = key;
    if (key === null || key === undefined) return;
    effectRef.current(key as NonNullable<K>, prev);
  }, [key]);
}

/** cond が false → true に変わったときに 1 回鳴らす（自分の手番になった、など） */
export function useSfxOnRise(cond: boolean, id: SfxId): void {
  useSfxOnChange(cond, (now) => {
    if (now) playSfx(id);
  });
}

export type CellsDiff = {
  /** 空 → 埋まった */
  placed: number[];
  /** 埋まっていた → 空 */
  emptied: number[];
  /** 埋まったまま中身が変わった */
  changed: number[];
};

/**
 * 盤面配列の前回との差分を求めて onDiff を呼ぶ（effect 内なので効果音向け）。
 * 自分・CPU・オンライン相手の手を区別せず、盤面が変われば拾う。
 * 盤の形が変わった・全部空になった・一度に多くのマスが空いた（リセット）ときは鳴らさない。
 */
export function useCellsSfx<T>(
  cells: readonly T[] | null | undefined,
  isEmpty: (cell: T) => boolean,
  onDiff: (diff: CellsDiff) => void
): void {
  const prevRef = useRef(cells);
  const isEmptyRef = useRef(isEmpty);
  const onDiffRef = useRef(onDiff);
  useEffect(() => {
    isEmptyRef.current = isEmpty;
    onDiffRef.current = onDiff;
  });
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = cells;
    if (!prev || !cells || prev === cells || prev.length !== cells.length) return;
    const empty = isEmptyRef.current;
    const diff: CellsDiff = { placed: [], emptied: [], changed: [] };
    let allEmpty = true;
    for (let i = 0; i < cells.length; i++) {
      const a = prev[i]!;
      const b = cells[i]!;
      const bEmpty = empty(b);
      if (!bEmpty) allEmpty = false;
      if (Object.is(a, b)) continue;
      const aEmpty = empty(a);
      if (aEmpty && !bEmpty) diff.placed.push(i);
      else if (!aEmpty && bEmpty) diff.emptied.push(i);
      else if (!aEmpty && !bEmpty) diff.changed.push(i);
    }
    if (!diff.placed.length && !diff.emptied.length && !diff.changed.length) return;
    if (allEmpty || diff.emptied.length > Math.max(4, cells.length / 4)) return;
    onDiffRef.current(diff);
  }, [cells]);
}

export { playSfx };

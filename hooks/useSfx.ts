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

export type PieceMoveSfxOptions = {
  /** 駒を置いた・着地した音 */
  place: SfxId;
  /** 駒を取った音 */
  capture?: SfxId;
  /** 動かすとき（置くだけでないとき）に最初に鳴らす音 */
  slide?: SfxId | null;
  /** 滑り終わるまでの時間（演出に合わせる。省略時は 0） */
  landDelayMs?: number;
  /** 複数取ったときの間隔 */
  captureStepMs?: number;
};

/**
 * 駒の移動・配置・取りを盤面差分から判定して鳴らす（盤面公開ゲーム向け）。
 * cells は駒をプリミティブに変換した配列（空マスは null）を渡す。
 * - 空マスが 1 つ埋まり、他が空かない → 配置
 * - どこかが空き、どこかが埋まる／中身が変わる → 移動（変わったマス・余分に空いたマスは取り）
 * - 空くだけ → 取り（除去）
 */
export function usePieceMoveSfx(
  cells: readonly (string | number | null)[] | null | undefined,
  options: PieceMoveSfxOptions
): void {
  const optRef = useRef(options);
  useEffect(() => {
    optRef.current = options;
  });
  useCellsSfx(cells, isNullCell, ({ placed, emptied, changed }) => {
    const o = optRef.current;
    const capture = o.capture ?? "capture";
    const step = o.captureStepMs ?? 110;
    const moved = emptied.length > 0 && placed.length + changed.length > 0;
    if (!moved) {
      if (placed.length > 0) playSfx(o.place);
      if (emptied.length > 0) playSfx(capture);
      else if (changed.length > 0) playSfx(o.place);
      return;
    }
    const land = o.landDelayMs ?? 0;
    if (o.slide) playSfx(o.slide, { volume: 0.7 });
    playSfx(o.place, { delayMs: land });
    // 移動元 1 マス以外に空いたマス + 移動先で相手駒と入れ替わったマス = 取った数
    const captures = emptied.length - 1 + (placed.length === 0 ? changed.length : 0);
    for (let i = 0; i < Math.min(4, captures); i++) {
      playSfx(capture, { delayMs: land + 40 + i * step });
    }
  });
}

function isNullCell(cell: string | number | null): boolean {
  return cell === null;
}

export { playSfx };

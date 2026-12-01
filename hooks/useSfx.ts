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
export function useSfxOnChange<K>(key: K, effect: (key: NonNullable<K>) => void): void {
  const prevRef = useRef<K>(key);
  const effectRef = useRef(effect);
  useEffect(() => {
    effectRef.current = effect;
  });
  useEffect(() => {
    if (Object.is(prevRef.current, key)) return;
    prevRef.current = key;
    if (key === null || key === undefined) return;
    effectRef.current(key as NonNullable<K>);
  }, [key]);
}

/** cond が false → true に変わったときに 1 回鳴らす（自分の手番になった、など） */
export function useSfxOnRise(cond: boolean, id: SfxId): void {
  useSfxOnChange(cond, (now) => {
    if (now) playSfx(id);
  });
}

export { playSfx };

"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * 画面が切り替わったら一番上に戻す。最初の表示では動かさない。
 * 準備画面の下にある開始ボタンを押すとページが下にずれたまま残り、スマホで盤が上に隠れるため。
 */
export function useScrollToTopOnChange(screen: string | boolean) {
  const shown = useRef(screen);
  useLayoutEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [screen]);
}

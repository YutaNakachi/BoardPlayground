"use client";

import { useSyncExternalStore } from "react";
import { jstToday } from "@/lib/stats/jst-date";

const subscribe = () => () => {};

/**
 * 日本時間の今日（YYYY-MM-DD）。
 * ページはビルド時に作り置きするので、最初の表示はビルドした日（builtOn）で揃え、読み込み後に今日へ切り替える。
 */
export function useJstToday(builtOn: string): string {
  return useSyncExternalStore(subscribe, jstToday, () => builtOn);
}

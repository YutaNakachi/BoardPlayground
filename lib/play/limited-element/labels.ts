import type { ElementKind } from "./types";

export const ELEMENT_LABEL: Record<ElementKind, string> = {
  rock: "グー",
  scissors: "チョキ",
  paper: "パー",
};

export function playerDisplayName(
  seat: number,
  mode: "duel" | "table",
  options?: { humanSeat?: number; isCpuMatch?: boolean }
): string {
  if (mode === "table") {
    return seat === 0 ? "あなた" : `CPU${seat}`;
  }
  if (options?.isCpuMatch) {
    return seat === (options.humanSeat ?? 0) ? "あなた" : "CPU";
  }
  return `プレイヤー${seat + 1}`;
}

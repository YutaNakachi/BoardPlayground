import type { ElementKind } from "./types";

export const ELEMENT_LABEL: Record<ElementKind, string> = {
  rock: "グー",
  scissors: "チョキ",
  paper: "パー",
};

export const ELEMENT_LABEL_EN: Record<ElementKind, string> = {
  rock: "Rock",
  scissors: "Scissors",
  paper: "Paper",
};

export function playerDisplayName(
  seat: number,
  mode: "duel" | "table",
  options?: { humanSeat?: number; isCpuMatch?: boolean; en?: boolean }
): string {
  const you = options?.en ? "You" : "あなた";
  if (mode === "table") {
    return seat === 0 ? you : `CPU${seat}`;
  }
  if (options?.isCpuMatch) {
    return seat === (options.humanSeat ?? 0) ? you : "CPU";
  }
  return options?.en ? `Player ${seat + 1}` : `プレイヤー${seat + 1}`;
}

/** 決勝だけの平均の裏側は2人固定。途中退出で空席があっても着席中の人は移動させない。 */
export function roomSizeChoices(slug: string, options: Record<string, unknown>): number[] {
  if (slug === "ludo" || slug === "nebula-link") return [2, 3, 4];
  if (slug === "number-read" && !options.finalOnly) return [2, 3, 4, 5];
  return [];
}

export function seatsFit(players: readonly { seatIndex: number }[], size: number) {
  return players.every(p => p.seatIndex < size);
}

export function resizePatch(options: Record<string, unknown>, playerCount: number) {
  return typeof options.firstPlayer === "number" && options.firstPlayer >= playerCount
    ? { playerCount, firstPlayer: 0 }
    : { playerCount };
}

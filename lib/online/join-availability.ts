import { nextFreeSeatIndex } from "./player-count";

export type JoinBlock = "playing" | "finished" | "full";
export type JoinPreview = { gameSlug: string; reason: JoinBlock | null };

export function newSeat(status: string, taken: number[], capacity: number):
  { reason: JoinBlock; seat: null } | { reason: null; seat: number } {
  if (status !== "waiting") {
    return { reason: status === "finished" ? "finished" : "playing", seat: null };
  }
  const seat = nextFreeSeatIndex(taken, capacity);
  return taken.length >= capacity || seat === null
    ? { reason: "full", seat: null }
    : { reason: null, seat };
}

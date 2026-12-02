/** 着手ペイロードの形式検証（adapter 共通） */

export function isBoardIndex(value: unknown, cellCount: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < cellCount
  );
}

export function isPlayerSeat(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

export function isFiniteInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && Number.isFinite(value);
}

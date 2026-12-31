import { HANDS } from "@/lib/play/jirai-glico";
import { ELEMENT_KINDS } from "@/lib/play/limited-element/types";
import type { MovePayload } from "./move-types";
import { isFiniteInt } from "./move-validation";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const requiredFields = {
  "monk-reveal": { index: isFiniteInt, call: (v: unknown) => typeof v === "boolean" },
  "monk-advance": {},
  "number-read": { action: isRecord },
  "limited-element-commit": { kind: (value: unknown) => ELEMENT_KINDS.some((kind) => kind === value) },
  "jirai-mines": { steps: (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(isFiniteInt) },
  "jirai-hand": { hand: (value: unknown) => HANDS.some((hand) => hand === value) },
  "three-fields-place": { placement: (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(isFiniteInt) },
  "declare-race-declare": { card: isFiniteInt, declared: isFiniteInt },
  "declare-race-judge": { judgement: (value: unknown) => value === "believe" || value === "doubt" },
  "declare-race-next": {},
  place: { index: isFiniteInt },
  give: { piece: isFiniteInt },
  "five-forms": { move: isRecord },
  "hasami-shogi": { from: isFiniteInt, to: isFiniteInt },
  brandubh: { from: isFiniteInt, to: isFiniteInt },
  "senkai-senki": { pieceId: isFiniteInt, action: isRecord },
  "nine-mens-morris": { point: isFiniteInt },
  drop: { col: isFiniteInt },
  nim: { heapIndex: isFiniteInt, count: isFiniteInt },
  checkers: { move: isRecord },
  mancala: { pit: isFiniteInt },
  "dots-boxes": { kind: isString, row: isFiniteInt, col: isFiniteInt },
  "fox-hounds": { from: isFiniteInt, to: isFiniteInt },
  "dejarik-place": { creature: isString, cell: isFiniteInt },
  "dejarik-move": { pieceId: isFiniteInt, to: isFiniteInt },
  "dejarik-attack": { pieceId: isFiniteInt, to: isFiniteInt },
  "dejarik-scout-end": {},
  "mini-shogi": { move: isRecord },
  "ludo-roll": {},
  "ludo-move": { tokenIndex: isFiniteInt },
  "ludo-end-turn": {},
  "nebula-spin": {},
  "nebula-place": {
    pieceId: isString,
    rotation: isFiniteInt,
    anchorRow: isFiniteInt,
    anchorCol: isFiniteInt,
  },
  "nebula-pass": {},
  "king-and-spy-commit": { cardId: isString },
  "king-and-spy-hand-ready": {},
  "overheat-place": { size: isString },
  "overheat-end": {},
} satisfies {
  [Type in MovePayload["type"]]: Record<
    Exclude<keyof Extract<MovePayload, { type: Type }>, "type">,
    (value: unknown) => boolean
  >;
};

function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function parseMoveRequest(
  body: unknown
): { move: MovePayload; expectedVersion: number | null | undefined; roundId?: string } | null {
  if (!isRecord(body)) return null;
  const { move, expectedVersion, roundId } = body;
  if (roundId !== undefined && typeof roundId !== "string") return null;
  if (!isRecord(move) || !isString(move.type) || !Object.hasOwn(requiredFields, move.type)) {
    return null;
  }
  if (expectedVersion != null && (!isFiniteInt(expectedVersion) || expectedVersion < 0)) {
    return null;
  }
  const fields = requiredFields[move.type as MovePayload["type"]];
  if (!Object.entries(fields).every(([key, validate]) => validate(move[key]))) {
    return null;
  }
  // 個別のルール・範囲・入れ子の内容は着手処理側で検証する。
  return { move: move as MovePayload, expectedVersion, ...(roundId !== undefined && { roundId }) };
}

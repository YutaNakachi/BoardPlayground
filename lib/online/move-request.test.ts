import assert from "node:assert/strict";
import { checkersMoves, initialCheckersBoard } from "@/lib/play/checkers";
import { placementHomeCells } from "@/lib/play/dejarik/board";
import { initialDejarik, placementPlayer } from "@/lib/play/dejarik/state";
import { foxHoundsMoves, initialFoxHounds } from "@/lib/play/fox-hounds";
import {
  initialKingAndSpyPublicState,
  initialKingAndSpySecrets,
} from "@/lib/play/king-and-spy/state";
import { initialMiniShogiState, miniShogiMoves } from "@/lib/play/mini-shogi";
import { initialReversiBoard, reversiLegalMoves } from "@/lib/play/reversi";
import { applyKingAndSpyOnlineMove } from "./king-and-spy-online";
import { parseMoveRequest } from "./move-request";
import { applyMove, createInitialState, turnSeatForState, type MovePayload } from "./moves";
import type { OnlineGameSlug } from "./types";

assert.equal(parseMoveRequest({ move: { type: "ludo-roll" }, roundId: "old" })?.roundId, "old");
for (const body of [
  { move: { type: "ludo-roll" }, roundId: 5 },
  null, [], "", 0, {},
  { move: { type: "limited-element-commit", kind: "invalid" } },
  { move: { type: "limited-element-commit" } },
  { move: { type: "jirai-mines", steps: [1, "2", 3] } },
  { move: { type: "jirai-mines", steps: [1, 2] } },
  { move: { type: "jirai-hand", hand: [] } },
  { move: { type: "jirai-hand", hand: "invalid" } },
  { move: null }, { move: [] }, { move: true }, { move: "place" },
  { move: {} }, { move: { type: 1 } }, { move: { type: "" } },
  { move: { type: "constructor" } }, { move: { type: "unknown" } },
  { move: { type: "place" } }, { move: { type: "place", index: "0" } },
  { move: { type: "checkers" } }, { move: { type: "mini-shogi", move: null } },
  { move: { type: "five-forms", move: [] } },
  { move: { type: "senkai-senki", pieceId: 0, action: "shoot" } },
  { move: { type: "place", index: 0 }, expectedVersion: "1" },
  { move: { type: "place", index: 0 }, expectedVersion: 1.5 },
  { move: { type: "place", index: 0 }, expectedVersion: -1 },
]) {
  assert.equal(parseMoveRequest(body), null, JSON.stringify(body));
}

function parseLegal(move: MovePayload) {
  const parsed = parseMoveRequest(JSON.parse(JSON.stringify({ move, expectedVersion: 0 })));
  assert.deepEqual(parsed, { move, expectedVersion: 0 });
  return parsed.move;
}

assert.equal(parseMoveRequest({ move: { type: "ludo-roll" } })?.expectedVersion, undefined);
assert.equal(parseMoveRequest({ move: { type: "ludo-roll" }, expectedVersion: null })?.expectedVersion, null);

const fox = initialFoxHounds();
const dejarik = initialDejarik(0);
const placing = placementPlayer(dejarik.placementStep, dejarik.firstPlayer);
const openings = {
  reversi: { type: "place", index: reversiLegalMoves(initialReversiBoard(), 0)[0] },
  "tic-tac-toe": { type: "place", index: 0 },
  gomoku: { type: "place", index: 0 },
  checkers: { type: "checkers", move: checkersMoves(initialCheckersBoard(), 0)[0] },
  "gravity-four": { type: "drop", col: 0 },
  nim: { type: "nim", heapIndex: 0, count: 1 },
  hex: { type: "place", index: 0 },
  mancala: { type: "mancala", pit: 0 },
  "dots-and-boxes": { type: "dots-boxes", kind: "h", row: 0, col: 0 },
  "fox-hounds": { type: "fox-hounds", ...foxHoundsMoves(fox, fox.current)[0] },
  dejarik: { type: "dejarik-place", creature: dejarik.unplaced[placing][0], cell: placementHomeCells(placing)[0] },
  "mini-shogi": { type: "mini-shogi", move: miniShogiMoves(initialMiniShogiState())[0] },
  ludo: { type: "ludo-roll" },
  "nebula-link": { type: "nebula-spin" },
  "overheat-chicken": { type: "overheat-place", size: "s" },
} satisfies Partial<Record<OnlineGameSlug, MovePayload>>;

for (const slug of Object.keys(openings) as (keyof typeof openings)[]) {
  const state = createInitialState(slug);
  const seat = turnSeatForState(slug, state);
  assert.notEqual(seat, null, slug);
  const result = applyMove(slug, state, seat!, parseLegal(openings[slug]));
  assert.ok(!("error" in result), `${slug}: ${JSON.stringify(result)}`);
}

const secrets = initialKingAndSpySecrets(0);
const result = applyKingAndSpyOnlineMove(
  initialKingAndSpyPublicState(0),
  secrets,
  0,
  parseLegal({ type: "king-and-spy-commit", cardId: secrets.hands[0][0].id })
);
assert.ok(!("error" in result), "king-and-spy");

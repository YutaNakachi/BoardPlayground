import {
  applyFiveFormsMove,
  dealFiveForms,
  fiveFormsMoves,
  initialFiveForms,
  SIZE,
  type Move as FiveFormsMove,
  type Player,
} from "@/lib/play/five-forms";
import { isBoardIndex } from "../move-validation";
import type {
  FiveFormsOnlineState,
  MoveAdapter,
  MovePayload,
} from "../move-types";

const CELL_COUNT = SIZE * SIZE;

/** 先手（盤の下側・player 0）を担当する部屋の席 */
export type FiveFormsStarterSeat = 0 | 1;

export function roleForFiveFormsSeat(
  seat: number,
  starterSeat: FiveFormsStarterSeat
): Player {
  return seat === starterSeat ? 0 : 1;
}

export function seatForFiveFormsRole(
  role: Player,
  starterSeat: FiveFormsStarterSeat
): FiveFormsStarterSeat {
  return role === 0 ? starterSeat : starterSeat === 0 ? 1 : 0;
}

function parseFiveFormsMove(move: MovePayload): FiveFormsMove | null {
  if (move.type !== "five-forms") return null;
  const raw = move.move;
  if (!raw || typeof raw !== "object") return null;
  if (raw.type === "pass") {
    if (raw.cardIndex !== 0 && raw.cardIndex !== 1) return null;
    return { type: "pass", cardIndex: raw.cardIndex };
  }
  if (raw.type === "play") {
    if (raw.cardIndex !== 0 && raw.cardIndex !== 1) return null;
    if (!isBoardIndex(raw.from, CELL_COUNT) || !isBoardIndex(raw.to, CELL_COUNT)) {
      return null;
    }
    return {
      type: "play",
      cardIndex: raw.cardIndex,
      from: raw.from,
      to: raw.to,
    };
  }
  return null;
}

function sameMove(a: FiveFormsMove, b: FiveFormsMove): boolean {
  if (a.type !== b.type || a.cardIndex !== b.cardIndex) return false;
  if (a.type === "play" && b.type === "play") {
    return a.from === b.from && a.to === b.to;
  }
  return a.type === "pass" && b.type === "pass";
}

function pickStarterSeat(rng: () => number = Math.random): FiveFormsStarterSeat {
  return rng() < 0.5 ? 0 : 1;
}

export const fiveFormsAdapter: MoveAdapter = {
  create() {
    const base = initialFiveForms(dealFiveForms());
    const starterSeat = pickStarterSeat();
    return {
      ...base,
      starterSeat,
      phase: "playing" as const,
    };
  },
  apply(state, move) {
    const s = state as FiveFormsOnlineState;
    if (s.phase === "game-over") return { error: "Game is over" };
    const parsed = parseFiveFormsMove(move);
    if (!parsed) return { error: "Invalid move" };
    const { phase: _phase, starterSeat, ...core } = s;
    const legal = fiveFormsMoves(core);
    if (!legal.some((m) => sameMove(m, parsed))) {
      return { error: "Illegal move" };
    }
    const nextCore = applyFiveFormsMove(core, parsed);
    if (nextCore === core) return { error: "Illegal move" };
    const seat =
      starterSeat === 0 || starterSeat === 1 ? starterSeat : 0;
    if (nextCore.result) {
      return {
        state: { ...nextCore, starterSeat: seat, phase: "game-over" },
        currentPlayer: null,
      };
    }
    return {
      state: { ...nextCore, starterSeat: seat, phase: "playing" },
      currentPlayer: seatForFiveFormsRole(nextCore.current, seat),
    };
  },
  canMove(state, seatIndex) {
    const s = state as FiveFormsOnlineState;
    if (s.phase === "game-over") return false;
    const seat =
      s.starterSeat === 0 || s.starterSeat === 1 ? s.starterSeat : 0;
    return roleForFiveFormsSeat(seatIndex, seat) === s.current;
  },
};

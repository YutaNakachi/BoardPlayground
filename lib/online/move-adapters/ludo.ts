import { applyLudoMove, endLudoTurn, initialLudo, rollLudo } from "@/lib/play/ludo";
import { requiredPlayerCountFromRoom } from "../game-options";
import { parseOpeningSeat } from "../player-count";
import type { MoveAdapter, LudoOnlineState } from "../move-types";

function ludoPlayerForSeat(state: LudoOnlineState, seatIndex: number): number | null {
  if (seatIndex < 0 || seatIndex >= state.activePlayers.length) return null;
  return state.activePlayers[seatIndex];
}

export function ludoSeatForPlayer(state: LudoOnlineState, player: number): number {
  const seat = state.activePlayers.indexOf(player);
  return seat >= 0 ? seat : 0;
}

export const ludoAdapter: MoveAdapter = {
  create({ gameOptions, maxPlayers }) {
    const playerCount = requiredPlayerCountFromRoom(
      "ludo",
      gameOptions,
      maxPlayers
    );
    const openingSeat =
      parseOpeningSeat(gameOptions, playerCount) ?? 0;
    const base = initialLudo(playerCount);
    const current =
      base.activePlayers[openingSeat] ?? base.activePlayers[0];
    return {
      ...base,
      current,
      phase: base.winner != null ? "game-over" : "playing",
      turnDice: null,
    };
  },
  apply(state, move) {
    const s = state as LudoOnlineState;
    if (move.type === "ludo-roll") {
      if (s.lastRoll != null) return { error: "Already rolled" };
      const afterRoll: LudoOnlineState = {
        ...rollLudo(s),
        phase: "playing",
      };
      if (afterRoll.lastRoll === null) return { error: "Cannot roll now" };
      const rollSeat = ludoSeatForPlayer(afterRoll, afterRoll.current);
      return {
        state: {
          ...afterRoll,
          turnDice: afterRoll.lastRoll,
        },
        currentPlayer: rollSeat,
      };
    }
    if (move.type === "ludo-move") {
      const next = applyLudoMove(s, { tokenIndex: move.tokenIndex });
      if (!next) return { error: "Illegal move" };
      const keepTurnDice =
        next.current === s.current
          ? (s.turnDice ?? s.lastRoll ?? null)
          : null;
      const withPhase: LudoOnlineState = {
        ...next,
        phase: next.winner != null ? "game-over" : "playing",
        turnDice: keepTurnDice,
      };
      return {
        state: withPhase,
        currentPlayer:
          next.winner != null
            ? null
            : ludoSeatForPlayer(withPhase, next.current),
      };
    }
    if (move.type === "ludo-end-turn") {
      const next = endLudoTurn(s);
      if (next === s) return { error: "Cannot end turn" };
      const withPhase: LudoOnlineState = {
        ...next,
        phase: next.winner != null ? "game-over" : "playing",
        turnDice: null,
      };
      return {
        state: withPhase,
        currentPlayer:
          next.winner != null
            ? null
            : ludoSeatForPlayer(withPhase, next.current),
      };
    }
    return { error: "Invalid move type" };
  },
  canMove(state, seatIndex) {
    const s = state as LudoOnlineState;
    const player = ludoPlayerForSeat(s, seatIndex);
    return player !== null && s.current === player;
  },
};

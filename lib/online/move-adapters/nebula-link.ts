import {
  applyNebulaPass,
  applyNebulaPlace,
  applyNebulaSpinRoulette,
  initialNebulaLink,
} from "@/lib/play/nebula-link";
import { requiredPlayerCountFromRoom } from "../game-options";
import { parseOpeningSeat } from "../player-count";
import type { MoveAdapter, NebulaOnlineState } from "../move-types";

export const nebulaLinkAdapter: MoveAdapter = {
  create({ gameOptions, maxPlayers }) {
    const playerCount = requiredPlayerCountFromRoom(
      "nebula-link",
      gameOptions,
      maxPlayers
    );
    const openingSeat =
      parseOpeningSeat(gameOptions, playerCount) ?? 0;
    const base = initialNebulaLink(playerCount);
    return {
      ...base,
      currentPlayer: openingSeat,
      phase: base.gameOver ? "game-over" : "playing",
    };
  },
  apply(state, move) {
    const s = state as NebulaOnlineState;
    if (move.type === "nebula-spin") {
      const next = applyNebulaSpinRoulette(s);
      if (!next) return { error: "Cannot spin" };
      return {
        state: { ...next, phase: "playing" },
        currentPlayer: next.currentPlayer,
      };
    }
    if (move.type === "nebula-place") {
      const next = applyNebulaPlace(s, {
        pieceId: move.pieceId,
        rotation: move.rotation,
        anchorRow: move.anchorRow,
        anchorCol: move.anchorCol,
      });
      if (!next) return { error: "Illegal placement" };
      const phase = next.gameOver ? "game-over" : "playing";
      return {
        state: { ...next, phase },
        currentPlayer: next.gameOver ? null : next.currentPlayer,
      };
    }
    if (move.type === "nebula-pass") {
      const next = applyNebulaPass(s);
      if (!next) return { error: "Cannot pass" };
      const phase = next.gameOver ? "game-over" : "playing";
      return {
        state: { ...next, phase },
        currentPlayer: next.gameOver ? null : next.currentPlayer,
      };
    }
    return { error: "Invalid move type" };
  },
  canMove(state, seatIndex) {
    return (state as NebulaOnlineState).currentPlayer === seatIndex;
  },
};

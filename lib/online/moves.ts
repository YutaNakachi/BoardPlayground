import { parseFirstPlayer } from "./game-options";
import { reversiAdapter } from "./move-adapters/reversi";
import { ticTacToeAdapter } from "./move-adapters/tic-tac-toe";
import { gomokuAdapter } from "./move-adapters/gomoku";
import { checkersAdapter } from "./move-adapters/checkers";
import { gravityFourAdapter } from "./move-adapters/gravity-four";
import { nimAdapter } from "./move-adapters/nim";
import { hexAdapter } from "./move-adapters/hex";
import { mancalaAdapter } from "./move-adapters/mancala";
import { dotsAndBoxesAdapter } from "./move-adapters/dots-and-boxes";
import { foxHoundsAdapter } from "./move-adapters/fox-hounds";
import { dejarikAdapter, dejarikTurnSeat } from "./move-adapters/dejarik";
import { miniShogiAdapter } from "./move-adapters/mini-shogi";
import { ludoAdapter, ludoSeatForPlayer } from "./move-adapters/ludo";
import { nebulaLinkAdapter } from "./move-adapters/nebula-link";
import { monkMemoryAdapter } from "./move-adapters/monk-memory";
import { numberReadAdapter } from "./move-adapters/number-read";
import { limitedElementAdapter } from "./move-adapters/limited-element";
import { jiraiGlicoAdapter } from "./move-adapters/jirai-glico";
import { threeFieldsAdapter } from "./move-adapters/three-fields";
import { kingAndSpyAdapter } from "./move-adapters/king-and-spy";
import { overheatChickenAdapter } from "./move-adapters/overheat-chicken";
import { givenFourAdapter } from "./move-adapters/given-four";
import { fiveFormsAdapter } from "./move-adapters/five-forms";
import { hasamiShogiAdapter } from "./move-adapters/hasami-shogi";
import { brandubhAdapter } from "./move-adapters/brandubh";
import { senkaiSenkiAdapter } from "./move-adapters/senkai-senki";
import { nineMensMorrisAdapter } from "./move-adapters/nine-mens-morris";
import { declareRaceAdapter } from "./move-adapters/declare-race";
import { seatForAttackRole } from "./game-options";
import { seatForFiveFormsRole } from "./move-adapters/five-forms";
import type {
  BrandubhOnlineState,
  DejarikOnlineState,
  FiveFormsOnlineState,
  GameState,
  LudoOnlineState,
  MoveAdapter,
  MovePayload,
  MoveResult,
  NebulaOnlineState,
} from "./move-types";
import type { OnlineGameSlug } from "./types";

export { dejarikTurnSeat };
export type {
  ReversiState,
  TttState,
  GomokuState,
  CheckersState,
  GravityFourState,
  NimState,
  HexState,
  MancalaLastMove,
  DotsBoxesOnlineState,
  MancalaState,
  FoxHoundsOnlineState,
  DejarikOnlineState,
  MiniShogiOnlineState,
  LudoOnlineState,
  NebulaOnlineState,
  KingAndSpyOnlineState,
  OverheatOnlineState,
  GivenFourOnlineState,
  FiveFormsOnlineState,
  HasamiShogiOnlineState,
  BrandubhOnlineState,
  SenkaiSenkiOnlineState,
  NineMensMorrisOnlineState,
  GameState,
  MovePayload,
} from "./move-types";

const adapters: Record<OnlineGameSlug, MoveAdapter> = {
  "reversi": reversiAdapter,
  "tic-tac-toe": ticTacToeAdapter,
  "gomoku": gomokuAdapter,
  "checkers": checkersAdapter,
  "gravity-four": gravityFourAdapter,
  "nim": nimAdapter,
  "hex": hexAdapter,
  "mancala": mancalaAdapter,
  "dots-and-boxes": dotsAndBoxesAdapter,
  "fox-hounds": foxHoundsAdapter,
  "dejarik": dejarikAdapter,
  "mini-shogi": miniShogiAdapter,
  "ludo": ludoAdapter,
  "nebula-link": nebulaLinkAdapter,
  "king-and-spy": kingAndSpyAdapter,
  "jirai-glico": jiraiGlicoAdapter,
  "monk-memory": monkMemoryAdapter,
  "number-read": numberReadAdapter,
  "limited-element": limitedElementAdapter,
  "three-fields": threeFieldsAdapter,
  "overheat-chicken": overheatChickenAdapter,
  "given-four": givenFourAdapter,
  "five-forms": fiveFormsAdapter,
  "hasami-shogi": hasamiShogiAdapter,
  "brandubh": brandubhAdapter,
  "senkai-senki": senkaiSenkiAdapter,
  "nine-mens-morris": nineMensMorrisAdapter,
  "declare-race": declareRaceAdapter,
};

/** 手番の room seat（move パイプライン・楽観更新用） */
export function turnSeatForState(
  slug: OnlineGameSlug,
  state: GameState
): number | null {
  if (state.phase === "game-over") return null;
  if (slug === "dejarik") {
    return dejarikTurnSeat(state as DejarikOnlineState);
  }
  if (slug === "nebula-link") {
    return (state as NebulaOnlineState).currentPlayer;
  }
  if (slug === "ludo") {
    const s = state as LudoOnlineState;
    return ludoSeatForPlayer(s, s.current);
  }
  if (slug === "brandubh") {
    const s = state as BrandubhOnlineState;
    return seatForAttackRole(s.current, s.attackSeat);
  }
  if (slug === "five-forms") {
    const s = state as FiveFormsOnlineState;
    const starter =
      s.starterSeat === 0 || s.starterSeat === 1 ? s.starterSeat : 0;
    return seatForFiveFormsRole(s.current, starter);
  }
  if ("current" in state && typeof state.current === "number") {
    return state.current;
  }
  return null;
}

export function createInitialState(
  slug: OnlineGameSlug,
  gameOptions?: unknown,
  maxPlayers?: number
): GameState {
  const firstPlayer = parseFirstPlayer(gameOptions);
  return adapters[slug].create({ firstPlayer, gameOptions, maxPlayers });
}

export function applyMove(
  slug: OnlineGameSlug,
  state: GameState,
  seatIndex: number,
  move: MovePayload,
  gameOptions?: unknown
): MoveResult {
  if (state.phase === "game-over") return { error: "Game is over" };

  const adapter = adapters[slug];
  if (!adapter.apply) return { error: "Secret state required" };
  const canMove = adapter.canMove
    ? adapter.canMove(state, seatIndex, gameOptions)
    : !("current" in state) || state.current === seatIndex;
  if (!canMove) return { error: "Not your turn" };

  return adapter.apply(state, move, { seatIndex, gameOptions });
}

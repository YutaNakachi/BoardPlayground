import type { DotsBoxesState, EdgeKind } from "@/lib/play/dots-and-boxes";
import type { Board as CheckersBoard, CheckersMove, Player } from "@/lib/play/checkers";
import type { Board as GravityFourBoard } from "@/lib/play/gravity-four";
import type { Board as GomokuBoard } from "@/lib/play/gomoku";
import type { Board as HexBoard } from "@/lib/play/hex";
import type {
  GivenFourPhase,
  GivenFourResult,
  PieceId,
} from "@/lib/play/given-four";
import type {
  FiveFormsState,
  Move as FiveFormsMove,
} from "@/lib/play/five-forms";
import type { HasamiShogiState } from "@/lib/play/hasami-shogi";
import type { BrandubhState } from "@/lib/play/brandubh";
import type {
  SenkaiAction,
  SenkaiState,
} from "@/lib/play/senkai-senki";
import type { MorrisState } from "@/lib/play/nine-mens-morris";
import type { ChipSize, OverheatState } from "@/lib/play/overheat-chicken";
import type { Board as ReversiBoard } from "@/lib/play/reversi";
import type { Board as TttBoard, TttHistories, TttMode } from "@/lib/play/tic-tac-toe";
import type { LudoState } from "@/lib/play/ludo";
import type { NebulaState } from "@/lib/play/nebula-link";
import type { KingAndSpyPublicState } from "@/lib/play/king-and-spy/types";
import type { AttackSeat, HoundsSeat } from "./game-options";
import type { FoxHoundsWinReason, Player as FoxHoundsPlayer } from "@/lib/play/fox-hounds";
import type { MiniShogiMove, MiniShogiState } from "@/lib/play/mini-shogi";
import type { CreatureType } from "@/lib/play/dejarik/board";
import type { DejarikState } from "@/lib/play/dejarik/state";
import type { JankenHand } from "@/lib/play/jirai-glico";
import type { ElementKind } from "@/lib/play/limited-element/types";
import type { JiraiGlicoOnlineState } from "./move-adapters/jirai-glico";
import type { LimitedElementOnlineState } from "./move-adapters/limited-element";
import type { ThreeFieldsOnlineState } from "./move-adapters/three-fields";
import type { Placement as ThreeFieldsPlacement } from "@/lib/play/three-fields";
import type { DeclareRaceOnlineState } from "./move-adapters/declare-race";
import type { Judgement } from "@/lib/play/declare-race";

export type ReversiState = {
  board: ReversiBoard;
  current: Player;
  passNotice: string | null;
  phase: "playing" | "game-over";
  counts?: [number, number];
};

export type TttState = {
  board: TttBoard;
  current: Player;
  phase: "playing" | "game-over";
  winner: Player | "draw" | null;
  mode: TttMode;
  histories: TttHistories;
};

export type GomokuState = {
  board: GomokuBoard;
  current: Player;
  phase: "playing" | "game-over";
  winner: Player | "draw" | null;
};

export type CheckersState = {
  board: CheckersBoard;
  current: Player;
  lockFrom: number | null;
  phase: "playing" | "game-over";
  winner: Player | null;
  notice: string | null;
};

export type GravityFourState = {
  board: GravityFourBoard;
  current: Player;
  phase: "playing" | "game-over";
  winner: Player | "draw" | null;
};

export type NimState = {
  heaps: number[];
  current: Player;
  phase: "playing" | "game-over";
  winner: Player | null;
};

export type HexState = {
  board: HexBoard;
  current: Player;
  phase: "playing" | "game-over";
  winner: Player | null;
};

export type MancalaLastMove = {
  seat: number;
  pit: number;
};

export type DotsBoxesOnlineState = DotsBoxesState & {
  phase: "playing" | "game-over";
};

export type MancalaState = {
  pits: number[];
  current: Player;
  notice: string | null;
  phase: "playing" | "game-over";
  winner: Player | "draw" | null;
  lastMove: MancalaLastMove | null;
};

export type FoxHoundsOnlineState = {
  board: (FoxHoundsPlayer | null)[];
  current: FoxHoundsPlayer;
  stallTurns: number;
  /** 対局中の seat↔役割（Realtime 同期用。部屋 options より優先） */
  houndsSeat: HoundsSeat;
  phase: "playing" | "game-over";
  winner: FoxHoundsPlayer | null;
  winReason: FoxHoundsWinReason | null;
};

export type DejarikOnlineState = DejarikState;

export type MiniShogiOnlineState = MiniShogiState & {
  phase: "playing" | "game-over";
  winner: Player | null;
};

export type LudoOnlineState = LudoState & {
  phase: "playing" | "game-over";
  /** 手番中の出目（移動後も手番が移るまで全員に表示） */
  turnDice?: number | null;
};

export type NebulaOnlineState = NebulaState & {
  phase: "playing" | "game-over";
};

export type KingAndSpyOnlineState = KingAndSpyPublicState;

export type OverheatOnlineState = OverheatState & {
  phase: "playing" | "game-over";
};

/** step はルール上の置く／渡す。phase はオンライン共通の進行。 */
export type GivenFourOnlineState = {
  board: (PieceId | null)[];
  pool: PieceId[];
  holding: PieceId | null;
  step: GivenFourPhase;
  current: Player;
  squareWins: boolean;
  result: GivenFourResult | null;
  ply: number;
  phase: "playing" | "game-over";
};

export type FiveFormsOnlineState = FiveFormsState & {
  /** 先手（盤下側・player 0）を担当する部屋の席。開始時にサーバーが抽選 */
  starterSeat: 0 | 1;
  phase: "playing" | "game-over";
};

export type HasamiShogiOnlineState = HasamiShogiState & {
  phase: "playing" | "game-over";
};

export type BrandubhWinReason =
  | "escape"
  | "king-captured"
  | "blocked"
  | "limit";

export type BrandubhOnlineState = {
  board: BrandubhState["board"];
  current: Player;
  ply: number;
  attackSeat: AttackSeat;
  phase: "playing" | "game-over";
  winner: Player | null;
  winReason: BrandubhWinReason | null;
};

export type SenkaiSenkiOnlineState = SenkaiState & {
  phase: "playing" | "game-over";
};

export type MorrisStep = "place" | "move" | "remove";

export type NineMensMorrisOnlineState = MorrisState & {
  step: MorrisStep;
  phase: "playing" | "game-over";
};

export type GameState =
  | import("./move-adapters/monk-memory").MonkMemoryOnlineState
  | import("./move-adapters/number-read").NumberReadOnlineState
  | LimitedElementOnlineState
  | JiraiGlicoOnlineState
  | ThreeFieldsOnlineState
  | DeclareRaceOnlineState
  | ReversiState
  | TttState
  | GomokuState
  | CheckersState
  | GravityFourState
  | NimState
  | HexState
  | MancalaState
  | DotsBoxesOnlineState
  | FoxHoundsOnlineState
  | DejarikOnlineState
  | MiniShogiOnlineState
  | LudoOnlineState
  | NebulaOnlineState
  | KingAndSpyOnlineState
  | OverheatOnlineState
  | GivenFourOnlineState
  | FiveFormsOnlineState
  | HasamiShogiOnlineState
  | BrandubhOnlineState
  | SenkaiSenkiOnlineState
  | NineMensMorrisOnlineState;

export type MovePayload =
  | { type: "monk-reveal"; index: number; call: boolean }
  | { type: "monk-advance" }
  | { type: "number-read"; action: import("@/lib/play/number-read").Move | { kind: "advance" } }
  | { type: "limited-element-commit"; kind: ElementKind }
  | { type: "jirai-mines"; steps: number[] }
  | { type: "jirai-hand"; hand: JankenHand }
  | { type: "three-fields-place"; placement: ThreeFieldsPlacement }
  | { type: "declare-race-declare"; card: number; declared: number }
  | { type: "declare-race-judge"; judgement: Judgement }
  | { type: "declare-race-next" }
  | { type: "place"; index: number }
  | { type: "give"; piece: number }
  | { type: "five-forms"; move: FiveFormsMove }
  | { type: "hasami-shogi"; from: number; to: number }
  | { type: "brandubh"; from: number; to: number }
  | { type: "senkai-senki"; pieceId: number; action: SenkaiAction }
  | { type: "nine-mens-morris"; point: number }
  | { type: "drop"; col: number }
  | { type: "nim"; heapIndex: number; count: number }
  | { type: "checkers"; move: CheckersMove }
  | { type: "mancala"; pit: number }
  | { type: "dots-boxes"; kind: EdgeKind; row: number; col: number }
  | { type: "fox-hounds"; from: number; to: number }
  | { type: "dejarik-place"; creature: CreatureType; cell: number }
  | { type: "dejarik-move"; pieceId: number; to: number }
  | { type: "dejarik-attack"; pieceId: number; to: number }
  | { type: "dejarik-scout-end" }
  | { type: "mini-shogi"; move: MiniShogiMove }
  | { type: "ludo-roll" }
  | { type: "ludo-move"; tokenIndex: number }
  | { type: "ludo-end-turn" }
  | { type: "nebula-spin" }
  | {
      type: "nebula-place";
      pieceId: string;
      rotation: number;
      anchorRow: number;
      anchorCol: number;
    }
  | { type: "nebula-pass" }
  | { type: "king-and-spy-commit"; cardId: string }
  | { type: "king-and-spy-hand-ready" }
  | { type: "overheat-place"; size: ChipSize }
  | { type: "overheat-end" };

export type MoveResult =
  | { state: GameState; currentPlayer: number | null }
  | { error: string };

export type MoveAdapter = {
  create: (options: {
    firstPlayer: Player;
    gameOptions?: unknown;
    maxPlayers?: number;
  }) => GameState;
  /** 秘匿状態を使うゲームはサーバー側の専用経路で着手する。 */
  apply?: (
    state: GameState,
    move: MovePayload,
    context: { seatIndex: number; gameOptions?: unknown }
  ) => MoveResult;
  canMove?: (state: GameState, seatIndex: number, gameOptions?: unknown) => boolean;
};

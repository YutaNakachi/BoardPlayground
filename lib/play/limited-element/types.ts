export type ElementKind = "rock" | "scissors" | "paper";

export const ELEMENT_KINDS: readonly ElementKind[] = [
  "rock",
  "scissors",
  "paper",
] as const;

export type ElementHand = Record<ElementKind, number>;

export type LimitedElementMode = "duel" | "table";

export type PlayerId = 0 | 1 | 2 | 3;

export type PlayerSnapshot = {
  stars: number;
  hand: ElementHand;
  eliminated: boolean;
};

export type DuelPair = { a: PlayerId; b: PlayerId };

export type LimitedElementPhase =
  | "selecting"
  | "revealing"
  | "game-over";

export type RevealRecord = {
  pair: DuelPair;
  plays: [ElementKind, ElementKind];
  /** null = あいこ */
  winner: PlayerId | null;
  loser: PlayerId | null;
};

export type TableStanding = {
  seat: PlayerId;
  stars: number;
  rank: number;
  survived: boolean;
  eliminated: boolean;
};

export type MatchResult = {
  winners: PlayerId[];
  draw: boolean;
  /** テーブル用：星の多い順 */
  standings?: TableStanding[];
  /** テーブル用：人間（席0）の結果 */
  human?: {
    seat: 0;
    survived: boolean;
    eliminated: boolean;
    rank: number;
    stars: number;
  };
};

export type LimitedElementState = {
  mode: LimitedElementMode;
  phase: LimitedElementPhase;
  players: PlayerSnapshot[];
  /** 1始まり */
  round: number;
  /** 2人戦の上限（12）。テーブルでは使わない */
  maxRounds: number;
  /** 今の勝負ペア */
  activePair: DuelPair | null;
  /** テーブル：同ラウンドの未処理ペア */
  pendingPairs: DuelPair[];
  byeSeat: PlayerId | null;
  commits: Partial<Record<PlayerId, ElementKind>>;
  lastReveal: RevealRecord | null;
  /**
   * ローカル対人で今カードを選ぶ席。
   * CPU・テーブルでは人間の席 or 進行中の席。
   */
  selectingSeat: PlayerId | null;
  /**
   * 今の勝負ペア開始時の手札（CPU の期待値計算用。確定後も参照）。
   */
  pairHandSnapshot: Partial<Record<PlayerId, ElementHand>>;
  result: MatchResult | null;
};

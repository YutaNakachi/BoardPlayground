export type PlayerId = 0 | 1;

/** グー / チョキ / パー */
export type JankenHand = "rock" | "scissors" | "paper";

export type JiraiGlicoResultReason = "goal" | "limit";

export type JiraiGlicoResult = {
  winner: PlayerId | null;
  reason: JiraiGlicoResultReason;
};

/** 公開・無効化済みの地雷（所有者と段） */
export type RevealedMine = {
  owner: PlayerId;
  step: number;
  /** 相手が踏んで無効化されたか。自分の公開のみなら false のまま有効 */
  disabled: boolean;
};

export type RoundEvent = {
  hands: [JankenHand, JankenHand];
  winner: PlayerId | null;
  /** 勝者が進んだあとの段（あいこなら null） */
  landedStep: number | null;
  /** 相手地雷を踏んだか */
  hitOpponentMine: boolean;
  /** 自分の地雷に止まって公開したか */
  revealedOwnMine: boolean;
  /** 後退後の段（地雷を踏んでいなければ landedStep と同じ） */
  finalStep: number | null;
};

export type JiraiGlicoState = {
  positions: [number, number];
  /** 各自の地雷（未公開含む。1〜45） */
  mines: [number[], number[]];
  /** 公開済み地雷 */
  revealed: RevealedMine[];
  /** あいこを除く勝負回数 */
  round: number;
  result: JiraiGlicoResult | null;
  lastEvent: RoundEvent | null;
};

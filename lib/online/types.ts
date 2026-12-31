export type PlayMode = "local" | "online" | "cpu";

export type RoomStatus = "waiting" | "playing" | "finished";

/** 席情報。他人の playerId は API から返さない（なりすまし防止）。 */
export type RoomPlayer = {
  seatIndex: number;
  displayName: string;
  presence?: "online" | "away" | "absent";
  /** 呼び出し元（x-player-token の持ち主）の席なら true */
  isMe?: boolean;
};

export type RoomInfo = {
  id: string;
  code: string;
  gameSlug: string;
  status: RoomStatus;
  maxPlayers: number;
  players: RoomPlayer[];
  /** ホストの席番号（不明なら null） */
  hostSeat: number | null;
  /** 呼び出し元の席番号（トークンが無い・一致しないときは null） */
  mySeat: number | null;
  gameOptions: Record<string, unknown>;
  roundId?: string;
  rematchReadySeats?: number[];
};

export type RoomGameState = {
  canAbandon?: boolean;
  state: unknown;
  version: number;
  currentPlayer: number | null;
};

/** Games that support online play (2-player or host-selected 2–5) */
export const ONLINE_GAME_SLUGS = [
  "number-read",
  "monk-memory",
  "reversi",
  "tic-tac-toe",
  "gomoku",
  "checkers",
  "gravity-four",
  "nim",
  "hex",
  "mancala",
  "dots-and-boxes",
  "fox-hounds",
  "dejarik",
  "mini-shogi",
  "ludo",
  "nebula-link",
  "king-and-spy",
  "jirai-glico",
  "limited-element",
  "three-fields",
  "overheat-chicken",
  "given-four",
  "five-forms",
  "hasami-shogi",
  "brandubh",
  "senkai-senki",
  "nine-mens-morris",
  "declare-race",
] as const;

export type OnlineGameSlug = (typeof ONLINE_GAME_SLUGS)[number];

export function isOnlineGame(slug: string): slug is OnlineGameSlug {
  return (ONLINE_GAME_SLUGS as readonly string[]).includes(slug);
}

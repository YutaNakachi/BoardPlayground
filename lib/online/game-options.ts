import type { DotsBoxesSize } from "@/lib/play/dots-and-boxes";
import { secondPlayer } from "@/lib/play/dejarik/state";
import type { TttMode } from "@/lib/play/tic-tac-toe";
import { parseHostStartsAsKing } from "@/lib/play/king-and-spy/game-options";
import type { KingAndSpyStoredOptions } from "@/lib/play/king-and-spy/online-options";
import {
  numberReadOptions,
  parseOpeningSeat,
  parsePlayerCount,
  requiredPlayerCountFromRoom,
  type PlayerCountOption,
} from "./player-count";
import type { OnlineGameSlug } from "./types";

export type { PlayerCountOption };
export { parsePlayerCount, requiredPlayerCountFromRoom, resolveMaxPlayers } from "./player-count";

export type FirstPlayerSeat = 0 | 1;

export type CommonGameOptions = {
  firstPlayer?: FirstPlayerSeat;
};

export type VariablePlayerGameOptions = {
  playerCount: PlayerCountOption;
  /** 席 index（0 .. playerCount-1）。未指定時は 0 */
  firstPlayer?: number;
};

export type TicTacToeGameOptions = {
  mode: TttMode;
  firstPlayer?: FirstPlayerSeat;
};

export type DotsBoxesGameOptions = CommonGameOptions & {
  size?: DotsBoxesSize;
};

export type HoundsSeat = 0 | 1;

export type FoxHoundsGameOptions = {
  houndsSeat?: HoundsSeat;
};

export type AttackSeat = 0 | 1;

export type BrandubhGameOptions = {
  attackSeat?: AttackSeat;
};

export type GivenFourGameOptions = CommonGameOptions & {
  squareWins?: boolean;
};

export type OnlineGameOptions =
  | { playerCount: number; finalOnly: boolean }
  | TicTacToeGameOptions
  | DotsBoxesGameOptions
  | FoxHoundsGameOptions
  | BrandubhGameOptions
  | GivenFourGameOptions
  | VariablePlayerGameOptions
  | KingAndSpyStoredOptions
  | CommonGameOptions;

export function parseSquareWins(raw: unknown): boolean {
  if (raw && typeof raw === "object" && "squareWins" in raw) {
    return (raw as { squareWins: unknown }).squareWins === true;
  }
  return false;
}

export function parseHoundsSeat(raw: unknown): HoundsSeat {
  if (raw && typeof raw === "object" && "houndsSeat" in raw) {
    const houndsSeat = (raw as { houndsSeat: unknown }).houndsSeat;
    if (houndsSeat === 0 || houndsSeat === 1) {
      return houndsSeat;
    }
  }
  return 0;
}

/** 猟犬(0)・ウサギ(1) の役割と seat の対応 */
export function roleForSeat(seat: number, houndsSeat: HoundsSeat): 0 | 1 {
  return seat === houndsSeat ? 0 : 1;
}

export function seatForRole(role: 0 | 1, houndsSeat: HoundsSeat): HoundsSeat {
  return role === 0 ? houndsSeat : houndsSeat === 0 ? 1 : 0;
}

export function parseAttackSeat(raw: unknown): AttackSeat {
  if (raw && typeof raw === "object" && "attackSeat" in raw) {
    const attackSeat = (raw as { attackSeat: unknown }).attackSeat;
    if (attackSeat === 0 || attackSeat === 1) {
      return attackSeat;
    }
  }
  return 0;
}

/** 攻め側(0)・守り側(1) の役割と seat の対応 */
export function roleForAttackSeat(seat: number, attackSeat: AttackSeat): 0 | 1 {
  return seat === attackSeat ? 0 : 1;
}

export function seatForAttackRole(role: 0 | 1, attackSeat: AttackSeat): AttackSeat {
  return role === 0 ? attackSeat : attackSeat === 0 ? 1 : 0;
}

export function initialCurrentPlayerSeat(
  slug: OnlineGameSlug,
  gameOptions: unknown,
  maxPlayers?: number
): number {
  const seatCount = requiredPlayerCountFromRoom(slug, gameOptions, maxPlayers);
  if (slug === "fox-hounds") {
    return parseHoundsSeat(gameOptions);
  }
  if (slug === "brandubh") {
    return parseAttackSeat(gameOptions);
  }
  if (slug === "dejarik") {
    return secondPlayer(parseFirstPlayer(gameOptions));
  }
  const opening = parseOpeningSeat(gameOptions, seatCount);
  if (opening !== null) return opening;
  return parseFirstPlayer(gameOptions);
}

function variablePlayerOpeningSeat(
  raw: unknown,
  playerCount: PlayerCountOption
): number | null {
  if (raw && typeof raw === "object" && "firstPlayer" in raw) {
    return parseOpeningSeat(raw, playerCount);
  }
  return 0;
}

function parseVariablePlayerGameOptions(raw: unknown): VariablePlayerGameOptions | null {
  if (raw == null) return null;
  if (typeof raw !== "object") return null;
  const keys = Object.keys(raw as object);
  if (!keys.every((key) => key === "firstPlayer" || key === "playerCount")) {
    return null;
  }
  const playerCount = parsePlayerCount(raw);
  if (playerCount === undefined) return null;
  const opening = variablePlayerOpeningSeat(raw, playerCount);
  if (opening === null) return null;
  return opening === 0
    ? { playerCount }
    : { playerCount, firstPlayer: opening };
}

function parseFoxHoundsGameOptions(raw: unknown): FoxHoundsGameOptions | null {
  if (raw == null) return {};
  if (typeof raw !== "object") return null;
  const keys = Object.keys(raw as object);
  if (!keys.every((key) => key === "houndsSeat")) return null;
  const houndsSeat = parseHoundsSeat(raw);
  return houndsSeat === 1 ? { houndsSeat: 1 } : {};
}

function parseBrandubhGameOptions(raw: unknown): BrandubhGameOptions | null {
  if (raw == null) return {};
  if (typeof raw !== "object") return null;
  const keys = Object.keys(raw as object);
  if (!keys.every((key) => key === "attackSeat")) return null;
  const attackSeat = parseAttackSeat(raw);
  return attackSeat === 1 ? { attackSeat: 1 } : {};
}

export function parseFirstPlayer(raw: unknown): FirstPlayerSeat {
  if (raw && typeof raw === "object" && "firstPlayer" in raw) {
    const firstPlayer = (raw as { firstPlayer: unknown }).firstPlayer;
    if (firstPlayer === 0 || firstPlayer === 1) {
      return firstPlayer;
    }
  }
  return 0;
}

function normalizeFirstPlayer(
  options: { firstPlayer?: FirstPlayerSeat }
): CommonGameOptions {
  return options.firstPlayer === 1 ? { firstPlayer: 1 } : {};
}

export function parseTicTacToeGameOptions(raw: unknown): TicTacToeGameOptions {
  const mode =
    raw &&
    typeof raw === "object" &&
    "mode" in raw &&
    (raw as { mode: unknown }).mode === "rotating"
      ? "rotating"
      : "classic";
  const firstPlayer = parseFirstPlayer(raw);
  if (firstPlayer === 1) {
    return { mode, firstPlayer: 1 };
  }
  return { mode };
}

function parseCommonGameOptions(raw: unknown): CommonGameOptions | null {
  if (raw == null) return {};
  if (typeof raw !== "object") return null;
  const keys = Object.keys(raw as object);
  if (keys.length === 0) return {};
  if (!keys.every((key) => key === "firstPlayer")) return null;
  const firstPlayer = parseFirstPlayer(raw);
  return normalizeFirstPlayer({ firstPlayer });
}

export function parseDotsBoxesSize(raw: unknown): DotsBoxesSize {
  if (raw && typeof raw === "object" && "size" in raw) {
    const size = (raw as { size: unknown }).size;
    if (size === 3 || size === 4 || size === 5) return size;
  }
  return 4;
}

function parseDotsBoxesGameOptions(raw: unknown): DotsBoxesGameOptions | null {
  if (raw == null) return { size: 4 };
  if (typeof raw !== "object") return null;
  const keys = Object.keys(raw as object);
  if (!keys.every((key) => key === "firstPlayer" || key === "size")) {
    return null;
  }
  if (
    "size" in (raw as object) &&
    (raw as { size: unknown }).size !== 3 &&
    (raw as { size: unknown }).size !== 4 &&
    (raw as { size: unknown }).size !== 5
  ) {
    return null;
  }
  const size = parseDotsBoxesSize(raw);
  const firstPlayer = parseFirstPlayer(raw);
  return {
    size,
    ...(firstPlayer === 1 ? { firstPlayer: 1 } : {}),
  };
}

function parseGivenFourGameOptions(raw: unknown): GivenFourGameOptions | null {
  if (raw == null) return {};
  if (typeof raw !== "object") return null;
  const keys = Object.keys(raw as object);
  if (!keys.every((key) => key === "firstPlayer" || key === "squareWins")) {
    return null;
  }
  if (
    "squareWins" in (raw as object) &&
    typeof (raw as { squareWins: unknown }).squareWins !== "boolean"
  ) {
    return null;
  }
  const firstPlayer = parseFirstPlayer(raw);
  const squareWins = parseSquareWins(raw);
  return {
    ...(firstPlayer === 1 ? { firstPlayer: 1 } : {}),
    ...(squareWins ? { squareWins: true } : {}),
  };
}

export function validateGameOptions(
  slug: OnlineGameSlug,
  raw: unknown
): OnlineGameOptions | null {
  switch (slug) {
    case "tic-tac-toe": {
      if (raw == null) return { mode: "classic" };
      if (typeof raw !== "object") return null;
      const keys = Object.keys(raw as object);
      if (!keys.every((key) => key === "mode" || key === "firstPlayer")) {
        return null;
      }
      const parsed = parseTicTacToeGameOptions(raw);
      if (
        "mode" in (raw as object) &&
        (raw as { mode: unknown }).mode !== "classic" &&
        (raw as { mode: unknown }).mode !== "rotating"
      ) {
        return null;
      }
      return parsed;
    }
    case "reversi":
    case "gomoku":
    case "checkers":
    case "gravity-four":
    case "nim":
    case "hex":
    case "overheat-chicken":
    case "mancala":
    case "dejarik":
    case "mini-shogi":
    case "hasami-shogi":
    case "senkai-senki":
    case "nine-mens-morris":
      return parseCommonGameOptions(raw);
    case "brandubh":
      return parseBrandubhGameOptions(raw);
    case "five-forms": {
      // 配札と先手はサーバー側。先手オプションは受け取らない
      if (raw == null) return {};
      if (typeof raw !== "object") return null;
      return Object.keys(raw as object).length === 0 ? {} : null;
    }
    case "dots-and-boxes":
      return parseDotsBoxesGameOptions(raw);
    case "given-four":
      return parseGivenFourGameOptions(raw);
    case "fox-hounds":
      return parseFoxHoundsGameOptions(raw);
    case "ludo":
    case "nebula-link":
      return parseVariablePlayerGameOptions(raw);
    case "number-read":
      return numberReadOptions(raw);
    case "monk-memory":
    case "declare-race":
      return parseCommonGameOptions(raw);
    case "limited-element":
    case "jirai-glico":
    case "three-fields":
      return raw == null || (typeof raw === "object" && !Array.isArray(raw) && Object.keys(raw).length === 0) ? {} : null;
    case "king-and-spy": {
      if (raw == null) return { hostStartsAsKing: true };
      if (typeof raw !== "object") return null;
      const keys = Object.keys(raw as object);
      if (
        !keys.every(
          (key) => key === "hostStartsAsKing" || key === "kingRoleSeat"
        )
      ) {
        return null;
      }
      if (
        "kingRoleSeat" in (raw as object) &&
        (raw as { kingRoleSeat: unknown }).kingRoleSeat !== 0 &&
        (raw as { kingRoleSeat: unknown }).kingRoleSeat !== 1
      ) {
        return null;
      }
      return {
        hostStartsAsKing: parseHostStartsAsKing(raw),
        ...("kingRoleSeat" in (raw as object)
          ? { kingRoleSeat: (raw as { kingRoleSeat: 0 | 1 }).kingRoleSeat }
          : {}),
      };
    }
  }
}

export function mergeGameOptions(
  slug: OnlineGameSlug,
  stored: unknown,
  partial: Record<string, unknown>
): OnlineGameOptions | null {
  const base = validateGameOptions(slug, stored);
  if (base === null && stored != null) return null;
  const merged = { ...(base ?? {}), ...partial };
  return validateGameOptions(slug, merged);
}

export function parseStoredGameOptions(
  slug: OnlineGameSlug,
  raw: unknown
): OnlineGameOptions {
  return validateGameOptions(slug, raw) ?? {};
}

/** デフォルト以外のオプション（DB に game_options 列が必要） */
export function hasNonDefaultGameOptions(
  slug: OnlineGameSlug,
  options: OnlineGameOptions
): boolean {
  if (parseFirstPlayer(options) === 1) return true;
  switch (slug) {
    case "tic-tac-toe":
      return (options as TicTacToeGameOptions).mode !== "classic";
    case "dots-and-boxes":
      return parseDotsBoxesSize(options) !== 4;
    case "given-four":
      return parseSquareWins(options);
    case "fox-hounds":
      return parseHoundsSeat(options) === 1;
    case "brandubh":
      return parseAttackSeat(options) === 1;
    case "ludo":
    case "nebula-link": {
      const count = parsePlayerCount(options) as PlayerCountOption | undefined;
      if (count !== undefined && count !== 2) return true;
      const opening = count
        ? variablePlayerOpeningSeat(options, count)
        : parseOpeningSeat(options, 2);
      return opening !== null && opening !== 0;
    }
    case "king-and-spy":
      return (
        parseHostStartsAsKing(options) === false ||
        ("kingRoleSeat" in options && options.kingRoleSeat !== undefined)
      );
    default:
      return Object.keys(options).length > 0;
  }
}

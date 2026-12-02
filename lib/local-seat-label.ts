import { getPlayerColorName } from "@/lib/player-colors";
import {
  formatSeatLabel,
  formatWinnersWithNames,
  getSeatDisplayName,
  localizePlayerNotice,
} from "@/lib/online/player-labels";
import type { RoomPlayer } from "@/lib/online/types";

export type LocalSeatLabelOptions = {
  /** 席番号とは別に色インデックスを指定（ルドーなど） */
  colorIndexForSeat?: (seat: number) => number;
};

/** ローカル対人（名前なし）の席表示名。色名のみ。 */
export function localSeatLabel(
  seat: number,
  options?: LocalSeatLabelOptions
): string {
  const colorIndex = options?.colorIndexForSeat?.(seat) ?? seat;
  return getPlayerColorName(colorIndex);
}

export function formatLocalWinnersLabel(
  winners: number[],
  options?: LocalSeatLabelOptions
): string {
  if (winners.length === 0) return "—";
  const names = winners.map((seat) => localSeatLabel(seat, options));
  return winners.length > 1 ? `${names.join("・")}（引き分け）` : names[0]!;
}

/** ローカル対人向けに「プレイヤーN」を色名へ置換（表示のみ） */
export function localizeLocalPlayerNotice(
  notice: string | null,
  options?: LocalSeatLabelOptions
): string | null {
  if (!notice) return notice;
  return notice.replace(/プレイヤー(\d+)/g, (_, num: string) =>
    localSeatLabel(Number(num) - 1, options)
  );
}

/**
 * オンラインなら表示名、ローカル対人なら色名。
 * CPU 対戦の「あなた／CPU」は呼び出し側の localCpuTurnLabel で付ける。
 */
export function playSeatLabel(
  isOnline: boolean,
  players: RoomPlayer[],
  seat: number,
  options?: LocalSeatLabelOptions
): string {
  if (isOnline) return formatSeatLabel(players, seat);
  return localSeatLabel(seat, options);
}

export function playSeatDisplayName(
  isOnline: boolean,
  players: RoomPlayer[],
  seat: number,
  options?: LocalSeatLabelOptions
): string {
  if (isOnline) return getSeatDisplayName(players, seat);
  return localSeatLabel(seat, options);
}

export function playWinnersLabel(
  isOnline: boolean,
  players: RoomPlayer[],
  winners: number[],
  options?: LocalSeatLabelOptions
): string {
  if (isOnline) return formatWinnersWithNames(players, winners);
  return formatLocalWinnersLabel(winners, options);
}

export function playPlayerNotice(
  isOnline: boolean,
  players: RoomPlayer[],
  notice: string | null,
  options?: LocalSeatLabelOptions
): string | null {
  if (isOnline) return localizePlayerNotice(notice, players);
  return localizeLocalPlayerNotice(notice, options);
}

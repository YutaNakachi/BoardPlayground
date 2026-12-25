import { rematchReadiness } from "./rematch-ready";
import type { RoomInfo } from "./types";

export type OnlineResultReplayProps = {
  onReplay?: () => void;
  replayLabel?: string;
  replayHint?: string;
  replayError?: string | null;
  replayLoading?: boolean;
  replayLoadingLabel?: string;
  onLeave?: () => void;
};

export type ReplayRoom = {
  room: RoomInfo | null;
  mySeat: number;
  isHost: boolean;
  rematchLoading: boolean;
  readyUpdating: boolean;
  leaving: boolean;
  error: string | null;
  handleRematchReady: (ready: boolean) => void;
  handleLeave: () => void;
};

export function getOnlineResultReplayProps(
  isOnline: boolean,
  online: ReplayRoom,
  onRematch: () => void,
  onLocalReset: () => void
): OnlineResultReplayProps {
  if (!isOnline) return { onReplay: onLocalReset };

  const { room, mySeat, isHost, rematchLoading, readyUpdating, error } = online;
  if (rematchLoading || readyUpdating || online.leaving) {
    return {
      replayLoading: true,
      replayLoadingLabel: online.leaving ? "退出中…" : readyUpdating ? "準備状態を保存中…" : "再戦準備中…",
    };
  }
  if (!room?.roundId || mySeat < 0) return { replayError: error };

  const { readyCount, guestCount, allReady } = rematchReadiness(room);
  const replayHint = `参加者の準備：${readyCount}/${guestCount}人`;
  if (isHost) {
    return {
      onReplay: allReady ? onRematch : undefined,
      replayLabel: "再戦を開始",
      replayHint,
      replayError: error,
      onLeave: online.handleLeave,
    };
  }
  const ready = room.rematchReadySeats?.includes(mySeat) ?? false;
  return {
    onReplay: () => online.handleRematchReady(!ready),
    replayLabel: ready ? "準備を取り消す" : "準備OK",
    replayHint: ready && allReady ? "ホストの開始を待っています" : replayHint,
    replayError: error,
    onLeave: online.handleLeave,
  };
}

/** 終局〜再戦完了までの start/rematch API 待ち */
export function isOnlineRematchLoading(
  loading: boolean,
  phase: string,
  roomStatus: string | undefined,
  gamePhase: string | undefined
): boolean {
  if (!loading) return false;
  const ended =
    phase === "finished" ||
    roomStatus === "finished" ||
    gamePhase === "game-over";
  return ended;
}

"use client";

import type { ReactNode } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { PendingJoinConnecting } from "@/components/play/shared/PendingJoinConnecting";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";
import { RoomInviteLink } from "@/components/play/shared/RoomInviteLink";
import type { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { canWatchGame } from "@/lib/online/room-invite";

type OnlineRoom = Pick<
  ReturnType<typeof useOnlineRoom>,
  | "completingPendingJoin"
  | "phase"
  | "room"
  | "players"
  | "maxPlayers"
  | "isHost"
  | "canStart"
  | "loading"
  | "mySeat"
  | "error"
  | "leaving"
  | "handleLeave"
  | "isSpectating"
>;

type Props = {
  online: OnlineRoom;
  onStart: () => void;
  canStart?: boolean;
  extra?: ReactNode;
};

export function shouldShowOnlineRoomGate(
  online: Pick<OnlineRoom, "completingPendingJoin" | "phase" | "room">
) {
  return online.completingPendingJoin || (online.phase === "waiting" && online.room !== null);
}

export function OnlineRoomGate({ online, onStart, canStart = online.canStart, extra }: Props) {
  const { gameSlug } = usePlayPage();
  if (online.completingPendingJoin) return <PendingJoinConnecting spectator={online.isSpectating} />;

  const { room } = online;
  if (!room || online.phase !== "waiting") return null;

  const targetCount = online.maxPlayers;
  const remaining = Math.max(0, targetCount - online.players.length);
  return (
    <PlaySetupCard
      title={remaining > 0 ? "対戦相手を待っています" : "全員そろいました"}
        description={online.isSpectating
          ? "対局が始まると盤面が表示されます"
          : "部屋コードか招待リンクを対戦相手に送ってください"}
    >
      <p className="font-mono text-3xl font-bold tracking-widest text-accent">
        {room.code}
      </p>
      {!online.isSpectating ? <RoomInviteLink gameSlug={gameSlug} code={room.code} /> : null}
      {online.isHost && canWatchGame(gameSlug) ? (
        <RoomInviteLink gameSlug={gameSlug} code={room.code} spectator />
      ) : null}
      {extra}
      <ul className="space-y-2 text-sm text-slate-300">
        {online.players.map((p) => (
          <li key={p.seatIndex}>
            席{p.seatIndex + 1}：{p.displayName}
            {p.seatIndex === room.hostSeat ? "（ホスト）" : ""}
          </li>
        ))}
      </ul>
      <p className="text-sm text-slate-400">
        {remaining > 0
          ? `人数：${targetCount}人（あと${remaining}人）`
          : `人数：${targetCount}人`}
      </p>
      {online.isHost && canStart ? (
        <button
          type="button"
          onClick={onStart}
          disabled={online.loading || online.leaving}
          className="btn-game"
        >
          {online.loading ? "開始中…" : "ゲーム開始"}
        </button>
      ) : (
        <p className="text-sm text-slate-400">
          {remaining > 0
            ? "参加者の入室を待っています…"
            : "ホストの開始を待っています…"}
        </p>
      )}
      {online.error ? <p role="alert" className="text-sm text-red-300">{online.error}</p> : null}
      {room.roundId && online.mySeat >= 0 ? (
        <button type="button" onClick={online.handleLeave} disabled={online.leaving || online.loading} className="btn-secondary btn-sm">
          {online.leaving ? "退出中…" : "部屋を退出"}
        </button>
      ) : null}
    </PlaySetupCard>
  );
}

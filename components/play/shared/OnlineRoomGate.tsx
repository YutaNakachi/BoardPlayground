"use client";

import { englishRoomError } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import type { ReactNode } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { PendingJoinConnecting } from "@/components/play/shared/PendingJoinConnecting";
import { PlayerAvatar } from "@/components/play/shared/PlayerAvatar";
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
  const en = useEnglish();
  const { gameSlug } = usePlayPage();
  if (online.completingPendingJoin) return <PendingJoinConnecting spectator={online.isSpectating} />;

  const { room } = online;
  if (!room || online.phase !== "waiting") return null;

  const targetCount = online.maxPlayers;
  const remaining = Math.max(0, targetCount - online.players.length);
  const waitingForPlayers = remaining > 0;
  const description = online.isSpectating
    ? (en ? "The board will appear when the game starts." : "対局が始まると盤面が表示されます")
    : waitingForPlayers
      ? (en ? "Send the room code or invite link to your opponent." : "部屋コードか招待リンクを対戦相手に送ってください")
      : online.isHost
        ? (en ? "You can start the game." : "ゲームを開始できます")
        : (en ? "Wait for the host to start." : "ホストが開始するまでお待ちください");
  return (
    <PlaySetupCard
      title={waitingForPlayers ? (en ? "Waiting for an opponent" : "対戦相手を待っています") : (en ? "Everyone is here" : "全員そろいました")}
      description={description}
    >
      <div className="rounded-2xl border border-dashed border-accent/50 bg-surface-base/70 px-6 py-3 shadow-inner">
        <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-fg-muted">{en ? "Room code" : "部屋コード"}</p>
        <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-accent">
          {room.code}
        </p>
      </div>
      {!waitingForPlayers && !online.isSpectating && (
        <p className="text-sm text-fg-muted">
          {en ? "Room full. The invite link is for returning players."
            : "満員です。招待リンクは参加済みの方の再入室に使えます。"}
        </p>
      )}
      {!online.isSpectating ? <RoomInviteLink gameSlug={gameSlug} code={room.code} /> : null}
      {online.isHost && canWatchGame(gameSlug) ? (
        <RoomInviteLink gameSlug={gameSlug} code={room.code} spectator />
      ) : null}
      {extra}
      <ul className="flex w-full max-w-sm flex-col gap-2 text-sm text-fg">
        {online.players.map((p) => (
          <li
            key={p.seatIndex}
            className="flex items-center gap-3 rounded-xl bg-surface-overlay/70 px-3 py-2 text-left ring-1 ring-surface-border animate-rise-in motion-reduce:animate-none"
          >
            <PlayerAvatar playerIndex={p.seatIndex} label={p.displayName} size="sm" />
            <span className="min-w-0 flex-1 truncate">
              {p.displayName}
            </span>
            {p.seatIndex === room.hostSeat ? (
              <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent ring-1 ring-accent/30">
                {en ? "Host" : "ホスト"}
              </span>
            ) : null}
          </li>
        ))}
        {Array.from({ length: remaining }, (_, i) => (
          <li
            key={`empty-${i}`}
            className="flex items-center gap-3 rounded-xl border border-dashed border-surface-border px-3 py-2 text-left text-fg-subtle"
            aria-hidden
          >
            <span className="inline-flex h-8 w-8 animate-pulse items-center justify-center rounded-full bg-surface-overlay motion-reduce:animate-none">?</span>
            {en ? "Waiting…" : "待機中…"}
          </li>
        ))}
      </ul>
      <p className="text-sm text-slate-400">
        {en ? `Players: ${online.players.length}/${targetCount}` : remaining > 0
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
          {online.loading ? (en ? "Starting…" : "開始中…") : (en ? "Start game" : "ゲーム開始")}
        </button>
      ) : waitingForPlayers || online.isHost || online.isSpectating ? (
        <p className="text-sm text-slate-400">
          {waitingForPlayers
            ? (en ? "Waiting for players…" : "参加者の入室を待っています…")
            : (en ? "Waiting for the host…" : "ホストがゲームを始めるのを待っています…")}
        </p>
      ) : null}
      {online.error ? <p role="alert" className="text-sm text-red-300">{en ? englishRoomError(online.error) : online.error}</p> : null}
      {online.isSpectating && (
        <a className="btn-secondary btn-md min-h-11" href={(en ? "/en" : "") + "/play/" + gameSlug}>
          {en ? "Stop watching" : "観戦を終了する"}
        </a>
      )}
      {room.roundId && online.mySeat >= 0 ? (
        <button type="button" onClick={online.handleLeave} disabled={online.leaving || online.loading} className="btn-secondary btn-sm">
          {online.leaving ? (en ? "Leaving…" : "退出中…") : (en ? "Leave room" : "部屋を退出")}
        </button>
      ) : null}
    </PlaySetupCard>
  );
}

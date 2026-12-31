"use client";

import { englishRoomError } from "@/lib/i18n/play";
import { isTemporarySeat } from "@/lib/online/room-token-store";
import { useEnglish } from "@/hooks/useEnglish";
import { useState, type ReactNode } from "react";
import { selectableClass } from "@/lib/chip-styles";
import { resizePatch, roomSizeChoices, seatsFit } from "@/lib/online/room-resize";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { PendingJoinConnecting } from "@/components/play/shared/PendingJoinConnecting";
import { PlayerAvatar } from "@/components/play/shared/PlayerAvatar";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";
import { RoomInviteLink } from "@/components/play/shared/RoomInviteLink";
import type { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { canWatchGame } from "@/lib/online/room-invite";

type OnlineRoom = Pick<
  ReturnType<typeof useOnlineRoom>,
  | "recoveryCode"
  | "retryConnection"
  | "reset"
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
  | "handleManageSeat"
  | "handleLeave"
  | "handleUpdateGameOptions"
  | "isSpectating"
>;

type Props = {
  online: OnlineRoom;
  onStart: () => void;
  canStart?: boolean;
  extra?: ReactNode;
};

export function shouldShowOnlineRoomGate(
  online: Pick<OnlineRoom, "recoveryCode" | "completingPendingJoin" | "phase" | "room">
) {
  return !!online.recoveryCode || online.completingPendingJoin || (online.phase === "waiting" && online.room !== null);
}

export function OnlineRoomGate({ online, onStart, canStart = online.canStart, extra }: Props) {
  const en = useEnglish();
  const [managing, setManaging] = useState(false);
  const [seatFailed, setSeatFailed] = useState(false);
  const [resizing, setResizing] = useState(false);
  const { gameSlug } = usePlayPage();
  if (online.recoveryCode) {
    return (
      <PlaySetupCard
        title={en ? "Your seat is saved" : "席を確保しました"}
        description={en ? "The room could not be loaded. Check your connection and try again."
          : "部屋の読み込みに失敗しました。通信環境を確認して再接続してください。"}
      >
        <p className="text-fg" role="status">
          {en ? "Room code" : "部屋コード"} <strong>{online.recoveryCode}</strong>
        </p>
        <button type="button" className="btn-primary btn-md min-h-11" disabled={online.loading}
          onClick={() => void online.retryConnection()}>
          {online.loading ? (en ? "Connecting…" : "接続中…") : (en ? "Reconnect" : "この部屋に再接続する")}
        </button>
        <button type="button" className="btn-secondary btn-md min-h-11" disabled={online.loading}
          onClick={online.reset}>
          {en ? "Back to setup (keep seat)" : "席を残して準備画面に戻る"}
        </button>
      </PlaySetupCard>
    );
  }
  if (online.completingPendingJoin) return <PendingJoinConnecting spectator={online.isSpectating} />;

  const { room } = online;
  if (!room || online.phase !== "waiting") return null;

  const targetCount = online.maxPlayers;
  const sizes = online.isHost ? roomSizeChoices(room.gameSlug, room.gameOptions) : [];
  const away = online.players.some(p => p.presence === "away" || p.presence === "absent");
  const busy = managing || online.loading || online.leaving || resizing;
  const remaining = Math.max(0, targetCount - online.players.length);
  const waitingForPlayers = remaining > 0;
  const description = away
    ? (en ? "After 3 minutes offline, a seat can be released by the host or another player can take over as host."
      : "通信が3分途切れると、ホストは不在の方の席を空けられます。ホストが不在なら、参加者がホストを引き継げます。")
    : online.isSpectating
    ? (en ? "The board will appear when the game starts." : "対局が始まると盤面が表示されます")
    : waitingForPlayers
      ? (en ? "Send the room code or invite link to your opponent." : "部屋コードか招待リンクを対戦相手に送ってください")
      : online.isHost
        ? (en ? "You can start the game." : "ゲームを開始できます")
        : (en ? "Wait for the host to start." : "ホストが開始するまでお待ちください");
  return (
    <PlaySetupCard
      title={away ? (en ? "Waiting for reconnection" : "再接続を待っています") : waitingForPlayers ? (en ? "Waiting for an opponent" : "対戦相手を待っています") : (en ? "Everyone is here" : "全員そろいました")}
      description={description}
    >
      <div className="rounded-2xl border border-dashed border-accent/50 bg-surface-base/70 px-6 py-3 shadow-inner">
        <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-fg-muted">{en ? "Room code" : "部屋コード"}</p>
        <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-accent">
          {room.code}
        </p>
      </div>
      {!online.isSpectating && isTemporarySeat(room.id) && (
        <p role="status" className="text-sm text-fg-muted">
          {en ? "This browser cannot save your seat. Closing or reloading this page may prevent you from returning."
            : "このブラウザでは参加情報を保存できません。画面を閉じたり再読み込みしたりすると席に戻れない場合があります。"}
        </p>
      )}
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
      {sizes.length > 0 ? (
        <fieldset disabled={busy} className="space-y-2 text-center">
          <legend className="mx-auto text-sm font-bold text-fg">
            {en ? "Players in this room" : "対戦人数"}
          </legend>
          <div className="flex flex-wrap justify-center gap-2">
            {sizes.map(size => (
              <button key={size} type="button" aria-pressed={size === targetCount}
                className={`min-h-11 min-w-11 rounded-full px-3 disabled:opacity-50 ${selectableClass(size === targetCount)}`}
                disabled={!seatsFit(online.players, size)}
                onClick={async () => {
                  if (size === targetCount) return;
                  setResizing(true);
                  try {
                    await online.handleUpdateGameOptions(resizePatch(room.gameOptions, size));
                  } finally {
                    setResizing(false);
                  }
                }}>
                {en ? size : `${size}人`}
              </button>
            ))}
          </div>
          <p className="text-xs text-fg-muted" role="status">
            {resizing ? (en ? "Saving…" : "変更中…")
              : (en ? "You can change the size without changing the invite link." : "人数を変えても、同じ招待リンクを使えます。")}
          </p>
          {sizes.some(size => !seatsFit(online.players, size)) ? (
            <p className="text-xs text-fg-muted">
              {en ? "Occupied seats cannot be removed." : "参加者がいる席は減らせません。"}
            </p>
          ) : null}
        </fieldset>
      ) : null}
      {extra}
      <ul className="flex w-full max-w-sm flex-col gap-2 text-sm text-fg">
        {online.players.map((p) => (
          <li
            key={p.seatIndex}
            className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-overlay/70 px-3 py-2 text-left ring-1 ring-surface-border animate-rise-in motion-reduce:animate-none"
          >
            <PlayerAvatar playerIndex={p.seatIndex} label={p.displayName} size="sm" />
            <span className="min-w-0 flex-1 truncate">
              {p.displayName}
            </span>
            {p.presence && (
              <span className="text-xs text-fg-muted">
                {p.presence === "online" ? (en ? "Online" : "接続中")
                  : p.presence === "away" ? (en ? "Reconnecting" : "再接続待ち") : (en ? "Offline" : "不在")}
              </span>
            )}
            {p.seatIndex === room.hostSeat ? (
              <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent ring-1 ring-accent/30">
                {en ? "Host" : "ホスト"}
              </span>
            ) : null}
            {p.presence === "absent" && !online.isSpectating && online.mySeat >= 0 &&
              p.seatIndex !== online.mySeat && (online.isHost || p.seatIndex === room.hostSeat) && (
              <button type="button" className="btn-secondary btn-sm min-h-11 w-full" disabled={busy}
                onClick={async () => {
                  const prompt = online.isHost
                    ? (en ? `Release ${p.displayName}’s seat? They will have to join again.`
                      : `${p.displayName}さんの席を空けますか？ 戻るには再参加が必要です。`)
                    : (en ? "Take over as host? The previous host keeps their seat."
                      : "ホストを引き継ぎますか？ 元のホストの席は残ります。");
                  if (!window.confirm(prompt)) return;
                  setManaging(true);
                  setSeatFailed(false);
                  try {
                    setSeatFailed(!await online.handleManageSeat(online.isHost ? "release" : "takeover", p.seatIndex));
                  } finally {
                    setManaging(false);
                  }
                }}>
                {online.isHost ? (en ? "Release seat" : "席を空ける") : (en ? "Take over as host" : "ホストを引き継ぐ")}
              </button>
            )}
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
      {seatFailed && <p role="alert" className="text-sm text-fg">
        {en ? "Could not update the room. Check who is connected." : "変更できませんでした。参加者の接続状況を確認してください。"}
      </p>}
      {online.isHost && canStart ? (
        <button
          type="button"
          onClick={() => {
            if (!away || window.confirm(en ? "A player is offline. Start anyway?"
              : "接続が途切れている参加者がいます。対局が進まなくなる可能性がありますが、開始しますか？")) onStart();
          }}
          disabled={busy}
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
        <button type="button" onClick={online.handleLeave} disabled={busy} className="btn-secondary btn-sm">
          {online.leaving ? (en ? "Leaving…" : "退出中…") : (en ? "Leave room" : "部屋を退出")}
        </button>
      ) : null}
    </PlaySetupCard>
  );
}

"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { PlayerAvatar } from "@/components/play/shared/PlayerAvatar";
import { useSfxOnRise } from "@/hooks/useSfx";
import {
  getOnlineMatchControl,
  getServerOnlineMatchControl,
  subscribeOnlineMatchControl,
} from "@/lib/online/match-control";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  SELF_OFFLINE_NOTICE,
  getOnlineConnectionNotice,
  getServerOnlineConnectionNotice,
  joinNotices,
  subscribeOnlineConnectionNotice,
} from "@/lib/online/connection-notice";

type Props = {
  playerIndex: number;
  playerLabel: string;
  stats?: string;
  action?: string;
  notice?: string;
  /** false: 「の手番」を付けない（同時進行向け） */
  showTurnPhrase?: boolean;
  /** プレイ画面の縦スペースを詰める */
  compact?: boolean;
  /** 案内が折り返しても盤がずれないよう、サブタイトルの行数を固定する */
  subtitleLines?: 1 | 2;
  /**
   * オンライン対戦で自分の手番か。false → true に変わったときに手番の合図音を鳴らす。
   * ローカル・CPU 対戦では渡さない（着手音だけで十分なため）。
   */
  myTurn?: boolean;
};

export function TurnBanner({
  playerIndex,
  playerLabel: rawLabel,
  stats,
  action: actionProp,
  notice: noticeProp,
  showTurnPhrase = true,
  compact = false,
  subtitleLines = 1,
  myTurn,
}: Props) {
  const en = useEnglish();
  const isSpectating = useSearchParams()?.has("watch");
  useSfxOnRise(Boolean(myTurn) && !isSpectating, "turn-chime");
  const { playMode } = usePlayPage();
  const playerLabel = en && playMode.mode !== "online" ? englishLabel(rawLabel) : rawLabel;
  const action = isSpectating ? undefined : actionProp;
  // オンライン対戦の接続通知（相手の切断など）を同じ 1 行に連結する
  const connectionNotice = useSyncExternalStore(
    subscribeOnlineConnectionNotice,
    getOnlineConnectionNotice,
    getServerOnlineConnectionNotice
  );
  const notice = joinNotices(noticeProp, en && connectionNotice
    ? connectionNotice === SELF_OFFLINE_NOTICE ? "Offline. The board will refresh on reconnect." : "Another player may be disconnected"
    : connectionNotice);
  const style = getPlayerTurnStyle(playerIndex);
  const hasSubtitle = Boolean(stats || action || notice);
  const isCpuTurn = playerLabel === "CPU";
  // 投了などで途中終了したら、結果は OnlineMatchFrame が出すので手番は隠す
  const endedEarly = useSyncExternalStore(
    subscribeOnlineMatchControl,
    () => Boolean(getOnlineMatchControl()?.ended),
    () => Boolean(getServerOnlineMatchControl())
  );
  if (endedEarly) return null;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-surface-raised/90 ${
        compact ? "px-3 py-2" : "px-3 py-2.5 sm:px-4 sm:py-3"
      } ${style.border} ${style.glow}`}
    >
      {/* 手番プレイヤー色のにじみ + 左端の色帯 */}
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${style.bannerGradient}`}
        aria-hidden
      />
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 w-1 ${style.dot}`}
        aria-hidden
      />
      <div className="relative flex items-center gap-3">
        <PlayerAvatar
          key={`${playerIndex}:${playerLabel}`}
          playerIndex={playerIndex}
          label={playerLabel}
          size={compact ? "sm" : "md"}
          online={playMode.mode === "online"}
          thinking={isCpuTurn}
          className="animate-turn-swap motion-reduce:animate-none"
        />
        <div className="min-w-0 flex-1">
          <p
            key={`${playerIndex}:${playerLabel}`}
            className="animate-turn-swap truncate font-display text-base font-extrabold leading-6 tracking-tight text-white motion-reduce:animate-none sm:text-lg"
          >
            <span className={style.label}>{playerLabel}</span>
            {showTurnPhrase ? (
              <span className="text-fg">{en ? " to move" : "の手番"}</span>
            ) : null}
          </p>
          <p
            className={`text-[13px] sm:text-sm ${
              subtitleLines === 2
                ? "h-10 overflow-hidden leading-5 line-clamp-2"
                : "min-h-5 leading-5"
            } ${hasSubtitle ? "" : "invisible"}`}
            aria-live="polite"
          >
            {stats ? <span className="text-fg-muted">{stats}</span> : null}
            {stats && (action || notice) ? (
              <span className="text-fg-subtle"> · </span>
            ) : null}
            {action ? (
              <span className={`font-medium ${style.label}`}>{action}</span>
            ) : null}
            {(stats || action) && notice ? (
              <span className="text-fg-subtle"> · </span>
            ) : null}
            {notice ? <span className="text-amber-200">{notice}</span> : null}
            {!hasSubtitle ? " " : null}
          </p>
        </div>
      </div>
    </div>
  );
}

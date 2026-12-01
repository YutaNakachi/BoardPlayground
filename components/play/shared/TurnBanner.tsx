"use client";

import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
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
};

export function TurnBanner({
  playerIndex,
  playerLabel,
  stats,
  action: actionProp,
  notice: noticeProp,
  showTurnPhrase = true,
  compact = false,
  subtitleLines = 1,
}: Props) {
  const isSpectating = useSearchParams()?.has("watch");
  const action = isSpectating ? undefined : actionProp;
  // オンライン対戦の接続通知（相手の切断など）を同じ 1 行に連結する
  const connectionNotice = useSyncExternalStore(
    subscribeOnlineConnectionNotice,
    getOnlineConnectionNotice,
    getServerOnlineConnectionNotice
  );
  const notice = joinNotices(noticeProp, connectionNotice);
  const style = getPlayerTurnStyle(playerIndex);
  const hasSubtitle = Boolean(stats || action || notice);

  return (
    <div
      className={`rounded-2xl border-2 ${compact ? "px-3 py-2.5" : "px-4 py-4"} ${style.border} ${style.bg} ${style.glow}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`flex h-3.5 w-3.5 shrink-0 animate-pulse rounded-full motion-reduce:animate-none ${style.dot} ${style.dotShadow}`}
          aria-hidden
        />
        <p className="font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
          <span className={style.label}>{playerLabel}</span>
          {showTurnPhrase ? (
            <span className="text-slate-200">の手番</span>
          ) : null}
        </p>
      </div>
      <p
        className={`${compact ? "mt-1" : "mt-2"} pl-7 text-sm ${
          subtitleLines === 2
            ? "h-10 overflow-hidden leading-5 line-clamp-2"
            : "min-h-[1.25rem]"
        } ${hasSubtitle ? "" : "invisible"}`}
      >
        {stats ? <span className="text-fg-muted">{stats}</span> : null}
        {stats && (action || notice) ? (
          <span className="text-slate-500"> · </span>
        ) : null}
        {action ? (
          <span className={`font-medium ${style.label}`}>{action}</span>
        ) : null}
        {(stats || action) && notice ? (
          <span className="text-slate-500"> · </span>
        ) : null}
        {notice ? <span className="text-amber-200">{notice}</span> : null}
        {!hasSubtitle ? "\u00A0" : null}
      </p>
    </div>
  );
}

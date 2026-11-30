"use client";

import type { ReactNode } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { formatResultWinnersLabel } from "@/lib/play/result-winners";

type Props = {
  winners: number[];
  details?: ReactNode;
  onReplay?: () => void;
  replayLabel?: string;
  replayHint?: string;
  replayError?: string | null;
  replayLoading?: boolean;
  replayLoadingLabel?: string;
  onLeave?: () => void;
  /** 再戦ボタンの直前に表示（先手選択など） */
  replayExtra?: ReactNode;
  /** オンライン対局など、席番号以外の勝者表示名を使う場合（指定時は CPU 自動変換より優先） */
  winnersLabel?: string;
  /** 1人用ゲームなど、勝者行を出さない場合 */
  solo?: boolean;
  /** 引き分けのときは「引き分け」だけ表示（「勝者：」なし） */
  draw?: boolean;
  /** 盤面の上に結果を表示するコンパクト版 */
  variant?: "default" | "inline";
};

export function ResultPanel({
  winners,
  details,
  onReplay,
  replayLabel = "もう一度",
  replayHint,
  replayError,
  replayLoading = false,
  replayLoadingLabel = "再戦準備中…",
  onLeave,
  replayExtra,
  winnersLabel,
  solo = false,
  draw = false,
  variant = "default",
}: Props) {
  const { playMode } = usePlayPage();
  const inline = variant === "inline";
  const winnerLine =
    winnersLabel ?? formatResultWinnersLabel(winners, playMode);

  return (
    <div
      className={
        inline
          ? "rounded-xl border border-surface-border bg-surface-raised p-4 text-center sm:p-5"
          : "rounded-2xl border border-surface-border bg-surface-raised p-6 text-center sm:p-8"
      }
    >
      <h2 className={inline ? "text-lg font-bold" : "text-2xl font-bold"}>
        ゲーム終了
      </h2>
      {!solo ? (
        <p className={inline ? "mt-2 text-base" : "mt-4 text-lg"}>
          {draw ? "引き分け" : `勝者：${winnerLine}`}
        </p>
      ) : null}
      {details ? <div className={inline ? "mt-2" : "mt-4"}>{details}</div> : null}
      {replayExtra ? <div className={inline ? "mt-4" : "mt-6"}>{replayExtra}</div> : null}
      {replayError ? <p className="mt-3 text-sm text-red-300" role="alert">{replayError}</p> : null}
      {!replayLoading && replayHint ? (
        <p className={inline ? "mt-4 text-sm text-fg-muted" : "mt-8 text-sm text-fg-muted"} role="status">
          {replayHint}
        </p>
      ) : null}
      {replayLoading ? (
        <p
          className={
            inline
              ? "mt-4 text-sm font-medium text-slate-200"
              : "mt-8 text-sm font-medium text-slate-200"
          }
          role="status"
          aria-live="polite"
        >
          {replayLoadingLabel}
        </p>
      ) : null}
      {!replayLoading && onReplay ? (
        <button
          type="button"
          onClick={onReplay}
          className={inline ? "btn-game mt-4" : "btn-game mt-8"}
        >
          {replayLabel}
        </button>
      ) : null}
      {!replayLoading && onLeave ? (
        <div className="mt-3">
          <button type="button" onClick={onLeave} className="btn-secondary btn-sm">部屋を退出</button>
        </div>
      ) : null}
    </div>
  );
}

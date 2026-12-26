"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { useState } from "react";
import { winningSideLabel } from "@/lib/play/king-and-spy/labels";
import type { KingAndSpyPublicState } from "@/lib/play/king-and-spy/types";

type Bump = { delta: number; key: number };

type Props = {
  state: KingAndSpyPublicState;
  seatLabels: [string, string];
  mySeat: 0 | 1;
  className?: string;
};

export function KingAndSpyMatchPanel({
  state,
  seatLabels,
  mySeat,
  className,
}: Props) {
  const en = useEnglish();
  const { scores, roundNumber, maxRounds, roundHistory, kingRoleSeat } = state;

  // 得点が増えたら数字を弾ませて「+N」を浮かべる（公開後に表示が更新されたときだけ）
  const [shown, setShown] = useState<[number, number]>(scores);
  const [bumps, setBumps] = useState<[Bump | null, Bump | null]>([null, null]);
  if (shown[0] !== scores[0] || shown[1] !== scores[1]) {
    const next: [Bump | null, Bump | null] = [bumps[0], bumps[1]];
    for (const seat of [0, 1] as const) {
      const delta = scores[seat] - shown[seat];
      if (delta > 0) next[seat] = { delta, key: (bumps[seat]?.key ?? 0) + 1 };
      else if (delta < 0) next[seat] = null;
    }
    setShown(scores);
    setBumps(next);
  }

  return (
    <div
      className={`space-y-3 rounded-2xl border border-slate-700/80 bg-slate-900/60 p-3 sm:p-4 ${className ?? ""}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-white">
          {en ? "Round " : "ラウンド"}{roundNumber}/{maxRounds}
        </p>
        <p className="text-xs text-fg-muted">
          {en ? `Lead by 3 or win on points after ${maxRounds} rounds` : `先に3点差をつけるか、${maxRounds}ラウンド終了時に得点が多ければ勝ち`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {([0, 1] as const).map((seat) => (
          <div
            key={`${seat}-${bumps[seat]?.key ?? 0}`}
            className={`relative rounded-xl border px-3 py-3 ${
              seat === mySeat
                ? "border-indigo-500/50 bg-indigo-950/30"
                : "border-slate-700/60 bg-slate-950/40"
            } ${
              state.phase === "game-over" && state.winner === seat
                ? "ks-champion"
                : bumps[seat]
                  ? "ks-box-flash"
                  : ""
            }`}
          >
            <p className="truncate text-xs text-fg-muted">{seatLabels[seat]}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-white">
              <span className={bumps[seat] ? "ks-pop" : undefined}>{scores[seat]}</span>
              <span className="ml-1 text-sm font-normal text-fg-subtle">{en ? "pts" : "点"}</span>
            </p>
            {bumps[seat] ? (
              <span
                className="ks-float pointer-events-none absolute right-3 top-3 rounded-full bg-amber-400/15 px-2 py-0.5 font-display text-sm font-bold text-amber-200 ring-1 ring-amber-300/40"
                aria-hidden
              >
                +{bumps[seat]!.delta}
              </span>
            ) : null}
            {state.phase !== "game-over" && (
              <p className="mt-1 text-xs text-slate-300">
                {seat === kingRoleSeat ? (
                  <span className="text-amber-200">{en ? "King" : "キング側"}</span>
                ) : (
                  <span className="text-rose-200">{en ? "Spy" : "スパイ側"}</span>
                )}
              </p>
            )}
          </div>
        ))}
      </div>

      {roundHistory.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-fg-muted">{en ? "Round history" : "ラウンド履歴"}</p>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
            {[...roundHistory].reverse().map((row) => (
              <li
                key={`${row.round}-${row.winnerSeat}-${row.winningSide}`}
                className="flex flex-wrap items-center gap-x-2 rounded-lg bg-slate-950/50 px-2 py-1.5 text-slate-300"
              >
                <span className="font-medium text-slate-200">R{row.round}</span>
                <span className="text-fg-subtle">
                  {seatLabels[row.kingSeat]}{en ? "= King ·" : "=キング ·"} {seatLabels[row.spySeat]}
                  {en ? "= Spy" : "=スパイ"}
                </span>
                <span className="text-indigo-300">
                  → {seatLabels[row.winnerSeat]} +{row.pointsAwarded} ·{" "}
                  {en ? englishLabel(winningSideLabel(row.winningSide)) : winningSideLabel(row.winningSide)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

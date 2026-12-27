"use client";

import { englishLabel, englishRoomError } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { useEffect, useRef, type ReactNode } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { PlayerAvatar } from "@/components/play/shared/PlayerAvatar";
import { formatLocalWinnersLabel } from "@/lib/local-seat-label";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import { formatResultWinnersLabel } from "@/lib/play/result-winners";
import { playSfx, resolveOutcomeSfx } from "@/lib/sfx";
import { gameEnd } from "@/lib/ga4";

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
  /** 駒の色が部屋の席と異なるゲームで使う勝者の表示色。 */
  winnerColorIndex?: number;
  /** 1人用ゲームなど、勝者行を出さない場合 */
  solo?: boolean;
  /** 引き分けのときは「引き分け」だけ表示（「勝者：」なし） */
  draw?: boolean;
  /** 勝敗を付けずに終わったとき（相手が戻らなかったなど） */
  noContest?: boolean;
  /** 盤面の上に結果を表示するコンパクト版 */
  variant?: "default" | "inline";
  /**
   * 終局の効果音の視点となる席（オンラインの自分の席など）。
   * 省略時は CPU 対戦なら人間の席、それ以外は中立の終了音。
   */
  sfxSeat?: number;
  /** false: 終局の効果音を鳴らさない（ゲーム側で鳴らす場合） */
  sfx?: boolean;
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
  winnerColorIndex,
  solo = false,
  draw = false,
  noContest = false,
  variant = "default",
  sfxSeat,
  sfx = true,
}: Props) {
  const en = useEnglish();
  const { playMode, gameSlug } = usePlayPage();
  useEffect(() => { gameEnd(gameSlug); }, [gameSlug]);
  useOutcomeSfx({
    enabled: sfx,
    winners,
    draw,
    solo,
    perspectiveSeat:
      sfxSeat ?? (playMode.mode === "cpu" ? playMode.humanSeat : undefined),
  });
  const inline = variant === "inline";
  const rawWinner =
    winnersLabel ??
    (playMode.mode === "local"
      ? formatLocalWinnersLabel(winners)
      : formatResultWinnersLabel(winners, playMode));
  const winnerLine = en && playMode.mode !== "online" ? englishLabel(rawWinner) : rawWinner;
  const singleWinner = !solo && !draw && winners.length === 1 ? winners[0]! : null;
  const colorIndex = singleWinner === null ? null : (winnerColorIndex ?? singleWinner);
  const style = colorIndex === null ? null : getPlayerTurnStyle(colorIndex);
  const humanLost =
    singleWinner !== null &&
    playMode.mode === "cpu" &&
    playMode.humanSeat !== undefined &&
    playMode.humanSeat >= 0 &&
    singleWinner !== playMode.humanSeat;

  return (
    <div
      className={`relative overflow-hidden text-center animate-rise-in motion-reduce:animate-none ${
        inline
          ? "rounded-2xl border p-4 sm:p-5"
          : "rounded-2xl border p-6 sm:p-8"
      } ${
        style
          ? `${style.border} bg-surface-raised ${style.glow}`
          : "border-surface-border bg-surface-raised"
      }`}
    >
      {/* 勝者色のにじみ（上から） */}
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${
          style ? style.bannerGradient : "from-white/[0.06] via-transparent to-transparent"
        }`}
        aria-hidden
      />
      {style && !humanLost ? <ResultSparkles /> : null}
      <div className="relative">
        <div className="flex items-center justify-center gap-3">
          {singleWinner !== null ? (
            <PlayerAvatar
              playerIndex={winnerColorIndex ?? singleWinner}
              label={winnerLine}
              size={inline ? "md" : "lg"}
            />
          ) : (
            <ResultEmblem kind={solo ? "solo" : noContest ? "none" : "draw"} large={!inline} />
          )}
          <div className="text-left">
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-fg-muted">
              {en ? "Game over" : "ゲーム終了"}
            </h2>
            {!solo ? (
              draw || noContest ? (
                <p className={`font-display font-extrabold text-white ${inline ? "text-xl" : "text-2xl sm:text-3xl"}`}>
                  {noContest ? (en ? "No winner" : "勝敗なし") : en ? "Draw" : "引き分け"}
                </p>
              ) : (
                <p className={`font-display font-extrabold ${inline ? "text-xl" : "text-2xl sm:text-3xl"}`}>
                  <span className="sr-only">{en ? "Winner: " : "勝者："}</span>
                  <span aria-hidden className="mr-1.5 align-middle text-xs font-semibold text-fg-muted">{en ? "Winner" : "勝者"}</span>
                  <span className={style ? style.label : "text-white"}>{winnerLine}</span>
                  {singleWinner !== null && !humanLost ? (
                    <TrophyIcon className="ml-1.5 inline-block h-5 w-5 align-[-2px] text-amber-300 animate-trophy-bob motion-reduce:animate-none sm:h-6 sm:w-6" />
                  ) : null}
                </p>
              )
            ) : (
              <p className={`font-display font-extrabold text-white ${inline ? "text-xl" : "text-2xl sm:text-3xl"}`}>
                {en ? "Well played!" : "おつかれさま！"}
              </p>
            )}
          </div>
        </div>
        {details ? <div className={`text-sm text-fg ${inline ? "mt-3" : "mt-4"}`}>{details}</div> : null}
        {replayExtra ? <div className={inline ? "mt-4" : "mt-6"}>{replayExtra}</div> : null}
        {replayError ? <p className="mt-3 text-sm text-red-300" role="alert">{en ? englishRoomError(replayError) : replayError}</p> : null}
        {!replayLoading && replayHint ? (
          <p className={inline ? "mt-4 text-sm text-fg-muted" : "mt-6 text-sm text-fg-muted"} role="status">
            {en ? englishLabel(replayHint) : replayHint}
          </p>
        ) : null}
        {replayLoading ? (
          <p
            className={
              inline
                ? "mt-4 text-sm font-medium text-fg"
                : "mt-6 text-sm font-medium text-fg"
            }
            role="status"
            aria-live="polite"
          >
            {en ? englishLabel(replayLoadingLabel) : replayLoadingLabel}
          </p>
        ) : null}
        {(!replayLoading && onReplay) || (!replayLoading && onLeave) ? (
          <div className={`flex flex-wrap items-center justify-center gap-2 ${inline ? "mt-4" : "mt-6"}`}>
            {!replayLoading && onReplay ? (
              <button type="button" onClick={onReplay} className="btn-game">
                <ReplayIcon />
                {en ? englishLabel(replayLabel) : replayLabel}
              </button>
            ) : null}
            {!replayLoading && onLeave ? (
              <button type="button" onClick={onLeave} className="btn-secondary btn-sm">{en ? "Leave room" : "部屋を退出"}</button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** 結果パネルが出たときに 1 回だけ勝ち・負け・引き分け・終了の音を鳴らす */
function useOutcomeSfx(input: {
  enabled: boolean;
  winners: number[];
  draw: boolean;
  solo: boolean;
  perspectiveSeat?: number;
}) {
  const playedRef = useRef(false);
  const outcome = resolveOutcomeSfx(input);
  const { enabled } = input;
  useEffect(() => {
    if (!enabled || playedRef.current) return;
    playedRef.current = true;
    playSfx(outcome, { delayMs: 120 });
  }, [enabled, outcome]);
}

function TrophyIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.35A5 5 0 0 1 13 14.9V17h3v3H8v-3h3v-2.1A5 5 0 0 1 8.35 12H8a4 4 0 0 1-4-4V5h3V3Zm0 4H6v1a2 2 0 0 0 1.2 1.83A5 5 0 0 1 7 9V7Zm10 0v2c0 .28-.02.56-.07.83A2 2 0 0 0 18 8V7h-1Z" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

function ResultEmblem({ kind, large }: { kind: "draw" | "solo" | "none"; large: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-surface-overlay font-display font-extrabold text-fg ring-2 ring-white/15 ${
        large ? "h-14 w-14 text-xl" : "h-10 w-10 text-base"
      }`}
      aria-hidden
    >
      {kind === "draw" ? "＝" : kind === "none" ? "－" : "★"}
    </span>
  );
}

/** 勝者パネルのきらめき（装飾。動きを減らす設定では静止） */
function ResultSparkles() {
  const dots = [
    { left: "8%", top: "18%", delay: "0ms", size: "h-1.5 w-1.5" },
    { left: "22%", top: "70%", delay: "500ms", size: "h-1 w-1" },
    { left: "78%", top: "22%", delay: "250ms", size: "h-2 w-2" },
    { left: "90%", top: "64%", delay: "900ms", size: "h-1 w-1" },
    { left: "60%", top: "10%", delay: "1200ms", size: "h-1 w-1" },
  ];
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {dots.map((d, i) => (
        <span
          key={i}
          className={`absolute rounded-full bg-amber-200 shadow-[0_0_8px_rgba(253,230,138,0.9)] animate-sparkle motion-reduce:animate-none motion-reduce:opacity-60 ${d.size}`}
          style={{ left: d.left, top: d.top, animationDelay: d.delay }}
        />
      ))}
    </div>
  );
}

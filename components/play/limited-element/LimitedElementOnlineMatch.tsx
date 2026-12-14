"use client";

import { useEnglish } from "@/hooks/useEnglish";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import type { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { playSfx, useSfxUnlock } from "@/hooks/useSfx";
import type { LimitedElementOnlineState } from "@/lib/online/move-adapters/limited-element";
import { formatSeatLabel, getSeatDisplayName } from "@/lib/online/player-labels";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { availableKinds } from "@/lib/play/limited-element/rules";
import type { ElementKind } from "@/lib/play/limited-element/types";
import { ElementHandFan } from "./ElementCard";
import { LimitedElementBoard } from "./LimitedElementBoard";
import { LE_FLIP_MS, LE_RESULT_MS, LE_REVEAL_TOTAL_MS, LE_STAR_MS, LE_TURN_HALF_MS } from "./limitedElementFx";

type Props = {
  online: ReturnType<typeof useOnlineRoom>;
  state: LimitedElementOnlineState;
  seat: 0 | 1;
};

type Showcase = {
  before: LimitedElementOnlineState;
  after: LimitedElementOnlineState;
  stage: "flipping" | "revealed" | "settled";
  reduced: boolean;
};

export function LimitedElementOnlineMatch({ online, state, seat }: Props) {
  const en = useEnglish();
  useSfxUnlock();
  const [picked, setPicked] = useState<ElementKind | null>(null);
  const [showcase, setShowcase] = useState<Showcase | null>(null);
  const resolvedRound = state.phase === "game-over" ? state.round : state.round - 1;

  // 公開の境目でだけ演出を開始する。同じ勝負の再取得ではタイマーを作り直さない。
  const lastAnimated = useRef(resolvedRound);
  const previousFrame = useRef(state);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  useEffect(() => {
    const before = previousFrame.current;
    previousFrame.current = state;
    if (resolvedRound <= lastAnimated.current || !state.lastReveal) return;
    lastAnimated.current = resolvedRound;
    timers.current.forEach(window.clearTimeout);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const flipWait = reduced ? 0 : LE_FLIP_MS;
    setPicked(null);
    setShowcase({ before, after: state, stage: "flipping", reduced });
    timers.current = [
      window.setTimeout(() => {
        setShowcase({ before, after: state, stage: "revealed", reduced });
        playSfx("card-flip");
        playSfx("reveal", { delayMs: reduced ? 0 : 80 });
      }, flipWait),
      window.setTimeout(() => {
        setShowcase({ before, after: state, stage: "settled", reduced });
        const winner = state.lastReveal?.winner;
        if (winner != null) playSfx(winner === seat ? "win" : "lose", { volume: 0.7 });
      }, flipWait + (reduced ? 0 : LE_RESULT_MS)),
      window.setTimeout(() => setShowcase(null), reduced ? 850 : LE_REVEAL_TOTAL_MS),
    ];
  }, [state, resolvedRound, seat]);

  const opponent = seat === 0 ? 1 : 0;
  const name = (player: number) => getSeatDisplayName(online.players, player);
  const confirmed = state.committedReady[seat];
  const finished = state.phase === "game-over";
  const choosing = !confirmed && !finished && !showcase && !!state.myHand;
  const bannerSeat = confirmed && !showcase ? opponent : seat;
  const settled = showcase?.stage === "settled";
  const frame = showcase ? settled ? showcase.after : showcase.before : state;
  const reveal = showcase?.after.lastReveal;
  const notice = settled && reveal
    ? reveal.winner === null ? (en ? "Tie" : "あいこ") : (en ? `${name(reveal.winner)} wins` : `${name(reveal.winner)}の勝ち`)
    : state.committedReady[opponent] ? (en ? "Your rival is ready" : "相手は選択済み") : undefined;

  return (
    <div className="le-scene mx-auto w-full max-w-lg space-y-2 sm:space-y-3" style={{
      "--le-turn-half": `${LE_TURN_HALF_MS}ms`,
      "--le-turn-delay": `${LE_FLIP_MS - LE_TURN_HALF_MS}ms`,
      "--le-flight-time": `${LE_STAR_MS}ms`,
    } as CSSProperties}>
      {state.result && !showcase ? (
        <ResultPanel
          variant="inline"
          winners={state.result.winners}
          winnersLabel={state.result.winners.map(name).join(en ? " & " : "・")}
          draw={state.result.draw}
          sfxSeat={seat}
          {...getOnlineResultReplayProps(true, online, () => online.handleRematch(), online.handleLeave)}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={bannerSeat}
          playerLabel={name(bannerSeat)}
          showTurnPhrase={false}
          stats={en ? `Hand ${showcase?.before.round ?? state.round}/${state.maxRounds}` : `勝負 ${showcase?.before.round ?? state.round}/${state.maxRounds}`}
          action={showcase ? (en ? "Revealing" : "公開中") : confirmed ? (en ? "Waiting for your rival" : "相手の選択待ち") : (en ? "Choose a card" : "カードを選ぶ")}
          notice={online.moveError ?? notice}
          myTurn={choosing && !online.movePending}
        />
      )}
      <LimitedElementBoard
        state={{
          ...frame,
          mode: "duel",
          phase: showcase ? "revealing" : state.phase,
          activePair: reveal?.pair ?? state.activePair,
          lastReveal: showcase ? reveal ?? null : state.lastReveal,
          pendingPairs: [],
          byeSeat: null,
        }}
        board={frame.totals}
        previousBoard={settled ? showcase.before.totals : null}
        onlineReady={showcase ? [true, true] : state.committedReady}
        seatLabel={(player) => formatSeatLabel(online.players, player, player === seat ? (en ? "You" : "あなた") : undefined)}
        revealing={!!showcase}
        revealed={!!showcase && showcase.stage !== "flipping"}
        settled={settled}
        starTransfer={settled && !showcase.reduced}
      />
      {!finished && !showcase && state.myHand && (
        <div className="space-y-1">
          <ElementHandFan
            hand={state.myHand}
            legal={choosing && !online.movePending ? availableKinds(state.myHand) : []}
            picked={picked}
            onPick={(kind) => { setPicked(kind); playSfx("card-pick"); }}
          />
          {choosing && (
            <div className="flex justify-center">
              <button type="button" className="btn-primary btn-md min-h-11 min-w-[8rem]"
                disabled={picked === null || online.movePending}
                onClick={() => {
                  if (picked === null) return;
                  playSfx("card-flip");
                  void online.handleMove({ type: "limited-element-commit", kind: picked })?.catch(() => undefined);
                }}>
                {en ? "Confirm" : "確定"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

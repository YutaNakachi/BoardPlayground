"use client";

import { useEffect, useRef, useState } from "react";
import { useEnglish } from "@/hooks/useEnglish";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import type { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { playSfx } from "@/hooks/useSfx";
import type { JiraiGlicoOnlineState } from "@/lib/online/move-adapters/jirai-glico";
import type { MovePayload } from "@/lib/online/move-types";
import { getSeatDisplayName } from "@/lib/online/player-labels";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { GOAL_STEP, HANDS, MINE_COUNT, type JankenHand } from "@/lib/play/jirai-glico";
import { JiraiGlicoHand, JiraiGlicoReveal } from "./JiraiGlicoHand";
import { JiraiGlicoMinePicker } from "./JiraiGlicoMinePicker";
import { JiraiGlicoStairs } from "./JiraiGlicoStairs";
import { useJiraiReveal } from "./useJiraiReveal";

type Props = {
  online: ReturnType<typeof useOnlineRoom>;
  state: JiraiGlicoOnlineState;
  seat: 0 | 1;
};

export function JiraiGlicoOnlineMatch({ online, state, seat }: Props) {
  const en = useEnglish();
  const [draft, setDraft] = useState<number[]>([]);
  const [hand, setHand] = useState<JankenHand | null>(null);
  const [showcase, setShowcase] = useState<JiraiGlicoOnlineState | null>(null);
  const previous = useRef(state);
  const { animation, explodeStep, animateReveal } = useJiraiReveal();

  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (state.duelNumber <= before.duelNumber || !state.lastEvent) return;
    setHand(null);
    setShowcase(state);
    animateReveal(before, state, () => setShowcase(null));
  }, [state, animateReveal]);

  const opponent = seat === 0 ? 1 : 0;
  const names = [getSeatDisplayName(online.players, 0), getSeatDisplayName(online.players, 1)] as const;
  const mineLabels: [string, string] = [...names];
  mineLabels[seat] = en ? "You" : "あなた";
  const placing = state.phase === "placement";
  const confirmed = state.committedReady[seat];
  const opponentReady = state.committedReady[opponent];
  const choosing = !confirmed && !showcase && !state.result;
  const positions = animation?.positions ?? state.positions;
  const revealed = animation?.revealed ?? state.revealed;
  const ownMines = placing && !confirmed ? draft : state.myMines ?? [];
  const event = showcase?.lastEvent;
  const displayEvent = animation?.faceUp === false ? null : event;
  const bannerSeat = choosing || showcase ? seat : opponent;
  const action = showcase ? (en ? "Revealing…" : "公開中…") : confirmed
    ? (en ? "Waiting for your rival" : "相手の選択待ち")
    : placing ? (en ? `Choose traps (${draft.length}/${MINE_COUNT})` : `地雷を置く段を選ぶ（${draft.length}/${MINE_COUNT}）`) : (en ? "Pick a hand" : "手を選ぶ");
  const eventNotice = displayEvent
    ? displayEvent.winner === null ? (en ? "Tie" : "あいこ")
      : explodeStep !== null ? (en ? `Trap! Back to step ${displayEvent.finalStep}` : `地雷！${displayEvent.finalStep}段へ後退`)
        : displayEvent.revealedOwnMine && positions[displayEvent.winner] === displayEvent.finalStep
          ? (en ? `${mineLabels[displayEvent.winner]}’s own trap revealed` : `${mineLabels[displayEvent.winner]}の地雷を公開`)
          : (en ? `${names[displayEvent.winner]} wins` : `${names[displayEvent.winner]}の勝ち`)
    : undefined;

  function submit(move: MovePayload) {
    playSfx("card-flip");
    void online.handleMove(move)?.catch(() => undefined);
  }

  return (
    <div className="mx-auto max-w-[35rem] space-y-2">
      {state.result && !showcase ? (
        <ResultPanel
          variant="inline"
          winners={state.result.winner === null ? [] : [state.result.winner]}
          winnersLabel={state.result.winner === null ? undefined : names[state.result.winner]}
          draw={state.result.winner === null}
          sfxSeat={seat}
          details={
            <p>{state.result.reason === "goal" && state.result.winner !== null
              ? (en ? `${names[state.result.winner]} reached the top.` : `${names[state.result.winner]}がゴールに到達しました。`)
              : (en ? "The round limit was reached, so the higher step decides." : "規定の手数が終了し、進んだ段数で結果が決まりました。")}</p>
          }
          {...getOnlineResultReplayProps(true, online, () => online.handleRematch(), online.handleLeave)}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={bannerSeat}
          playerLabel={names[bannerSeat]}
          showTurnPhrase={false}
          stats={placing ? undefined : en
            ? `You step ${Math.min(positions[seat], GOAL_STEP)} · ${names[opponent]} step ${Math.min(positions[opponent], GOAL_STEP)}`
            : `あなた ${Math.min(positions[seat], GOAL_STEP)}段・${names[opponent]} ${Math.min(positions[opponent], GOAL_STEP)}段`}
          action={action}
          notice={online.moveError ?? eventNotice ?? (opponentReady ? (en ? "Your rival is ready" : "相手は選択済み") : undefined)}
          myTurn={choosing && !online.movePending}
        />
      )}
      <JiraiGlicoStairs
        positions={positions}
        revealed={revealed}
        ownMines={ownMines.filter((step) => !revealed.some((mine) => mine.owner === seat && mine.step === step))}
        playerLabels={names}
        mineLabels={mineLabels}
        explodeStep={explodeStep}
        jumping={animation?.jumping}
        falling={animation?.falling}
        goal={state.result?.reason === "goal" && positions.some((step) => step >= GOAL_STEP)}
      />
      {choosing && placing && (
        <div className="flex flex-col gap-1">
          <JiraiGlicoMinePicker selected={draft} maxCount={MINE_COUNT} onToggle={(step) => {
            if (online.movePending) return;
            playSfx("select");
            setDraft((current) => current.includes(step)
              ? current.filter((mine) => mine !== step)
              : current.length < MINE_COUNT ? [...current, step] : current);
          }} />
          <button type="button" className="btn-primary btn-md min-h-11"
            disabled={online.movePending || draft.length !== MINE_COUNT}
            onClick={() => submit({ type: "jirai-mines", steps: draft })}>
            {en ? "Confirm traps" : "地雷を確定"}
          </button>
        </div>
      )}
      {choosing && !placing && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
            {HANDS.map((kind) => (
              <button key={kind} type="button" aria-pressed={hand === kind}
                className={`btn-secondary min-h-11 min-w-11 flex-col gap-0 px-1 py-1 text-amber-200 ${hand === kind ? "ring-2 ring-accent" : ""}`}
                disabled={online.movePending}
                onClick={() => { playSfx("select"); setHand(kind); }}>
                <JiraiGlicoHand hand={kind} />
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary btn-md min-h-11"
            disabled={online.movePending || hand === null}
            onClick={() => { if (hand) submit({ type: "jirai-hand", hand }); }}>
            {en ? "Play this hand" : "この手で確定"}
          </button>
        </div>
      )}
      {(showcase || (!placing && confirmed)) && (
        <JiraiGlicoReveal hands={displayEvent?.hands ?? null} labels={names} ready={showcase ? [true, true] : state.committedReady} />
      )}
    </div>
  );
}

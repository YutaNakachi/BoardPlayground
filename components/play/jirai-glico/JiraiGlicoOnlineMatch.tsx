"use client";

import { useEffect, useRef, useState } from "react";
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
  mineLabels[seat] = "あなた";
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
  const action = showcase ? "公開中…" : confirmed
    ? "相手の選択待ち"
    : placing ? `地雷を選ぶ（${draft.length}/${MINE_COUNT}）` : "手を選ぶ";
  const eventNotice = displayEvent
    ? displayEvent.winner === null ? "あいこ"
      : explodeStep !== null ? `地雷！${displayEvent.finalStep}段へ後退`
        : displayEvent.revealedOwnMine && positions[displayEvent.winner] === displayEvent.finalStep
          ? `${mineLabels[displayEvent.winner]}の地雷を公開`
          : `${names[displayEvent.winner]}の勝ち`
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
              ? `${names[state.result.winner]}がゴールに到達しました。`
              : "規定の手数が終了し、進んだ段数で結果が決まりました。"}</p>
          }
          {...getOnlineResultReplayProps(true, online, () => online.handleRematch(), online.handleLeave)}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={bannerSeat}
          playerLabel={bannerSeat === seat ? "あなた" : names[bannerSeat]}
          showTurnPhrase={!showcase}
          stats={placing ? undefined : `あなた ${Math.min(positions[seat], GOAL_STEP)}段・${names[opponent]} ${Math.min(positions[opponent], GOAL_STEP)}段`}
          action={action}
          notice={online.moveError ?? eventNotice ?? (opponentReady ? "相手は選択済み" : undefined)}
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
            地雷を確定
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
            この手で確定
          </button>
        </div>
      )}
      {(showcase || (!placing && confirmed)) && (
        <JiraiGlicoReveal hands={displayEvent?.hands ?? null} labels={names} ready={showcase ? [true, true] : state.committedReady} />
      )}
    </div>
  );
}

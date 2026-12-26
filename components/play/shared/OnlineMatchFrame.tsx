"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { useEnglish } from "@/hooks/useEnglish";
import { englishRoomError } from "@/lib/i18n/play";
import { ABANDON_AFTER_MS } from "@/lib/online/forfeit";
import {
  getOnlineMatchControl,
  getServerOnlineMatchControl,
  subscribeOnlineMatchControl,
  type OnlineMatchControl,
} from "@/lib/online/match-control";
import { getSeatDisplayName } from "@/lib/online/player-labels";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";

/** ゲーム画面を包み、オンライン対局の投了ボタン（盤の下）と、途中終了の結果（盤の上）を出す */
export function OnlineMatchFrame({ children }: { children: ReactNode }) {
  const match = useSyncExternalStore(
    subscribeOnlineMatchControl,
    getOnlineMatchControl,
    getServerOnlineMatchControl
  );
  return (
    <>
      {match?.ended ? <EndedMatch match={match} ended={match.ended} /> : null}
      <div inert={match?.ended ? true : undefined}>{children}</div>
      {match && !match.ended ? <EndMatchControls match={match} /> : null}
    </>
  );
}

function EndedMatch({ match, ended }: { match: OnlineMatchControl; ended: NonNullable<OnlineMatchControl["ended"]> }) {
  const en = useEnglish();
  const { forfeit, online } = ended;
  const replay = getOnlineResultReplayProps(true, online, () => online.handleRematch(), () => undefined);
  const resigned = forfeit.kind === "resign";
  const winner = forfeit.seat === 0 ? 1 : 0;
  const name = getSeatDisplayName(match.players, forfeit.seat);
  return (
    <div className="mx-auto mb-3 max-w-xl">
      <ResultPanel
        variant="inline"
        sfxSeat={match.mySeat >= 0 ? match.mySeat : undefined}
        winners={resigned ? [winner] : []}
        noContest={!resigned}
        winnersLabel={resigned ? getSeatDisplayName(match.players, winner) : undefined}
        details={
          <p className="text-fg-muted">
            {resigned
              ? en ? `${name} resigned.` : `${name} が投了しました。`
              : en ? "A player did not come back, so the game ended with no winner." : "相手が戻らなかったため、勝敗なしで対局を終えました。"}
          </p>
        }
        {...replay}
      />
    </div>
  );
}

function EndMatchControls({ match }: { match: OnlineMatchControl }) {
  const en = useEnglish();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="mx-auto mt-4 flex max-w-xl flex-col items-center gap-2 text-center text-sm">
      {match.opponentAway ? <AbandonControl key={match.version} match={match} /> : null}
      {confirming ? (
        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label={en ? "Confirm resignation" : "投了の確認"}>
          <p className="basis-full text-fg">{en ? "Resign? Your opponent will win." : "投了しますか？相手の勝ちになります。"}</p>
          <button type="button" className="btn-primary btn-sm min-h-11 px-4" disabled={match.busy} onClick={() => match.endMatch("resign")}>
            {en ? "Resign" : "投了する"}
          </button>
          <button type="button" autoFocus className="btn-secondary btn-sm min-h-11 px-4" onClick={() => setConfirming(false)}>
            {en ? "Keep playing" : "対局を続ける"}
          </button>
        </div>
      ) : (
        <button type="button" className="btn-secondary btn-sm min-h-11 px-4" onClick={() => setConfirming(true)}>
          {en ? "Resign" : "投了"}
        </button>
      )}
      {match.error ? <p role="alert" className="text-red-300">{en ? englishRoomError(match.error) : match.error}</p> : null}
    </div>
  );
}

/** 相手がいない間だけ置かれ、手が進むと数え直す（key に version を使う） */
function AbandonControl({ match }: { match: OnlineMatchControl }) {
  const en = useEnglish();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), ABANDON_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!ready) {
    return <p className="text-fg-muted">{en ? "If your opponent is away for 3 minutes, you can end the game." : "相手が3分たっても戻らないときは、勝敗なしで対局を終えられます。"}</p>;
  }
  return (
    <button type="button" className="btn-secondary btn-sm min-h-11 px-4" disabled={match.busy} onClick={() => match.endMatch("abandoned")}>
      {en ? "End game (no winner)" : "対局を終える（勝敗なし）"}
    </button>
  );
}

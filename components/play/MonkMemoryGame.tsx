"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { useCallback, useState } from "react";
import { localSeatLabel } from "@/lib/local-seat-label";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  advance, canCall, finished, reveal, role, startMemory, type MemoryGame,
} from "@/lib/play/monk-memory";
import { usePlayPage } from "./PlayPageContext";
import { MonkCard, Portrait } from "./MonkCard";
import { usePlaySetupNavigation } from "./usePlaySetupNavigation";
import { ResultPanel } from "./shared/ResultPanel";
import { SetupPanel } from "./shared/SetupPanel";
import { TurnBanner } from "./shared/TurnBanner";

export function MonkMemoryGame() {
  const en = useEnglish();
  const { recordLocalPlay } = usePlayPage();
  const [game, setGame] = useState<MemoryGame | null>(null);
  const reset = useCallback(() => setGame(null), []);
  usePlaySetupNavigation(!game, reset);

  function start() {
    recordLocalPlay();
    setGame(startMemory());
  }

  if (!game) {
    return (
      <SetupPanel
        title={en ? "Call the Monk" : "坊主宣言"}
        description={en ? "Match two crests. Think you know where a monk is? Call it before you flip!" : "同じ紋の札をそろえよう。坊主の場所が読めたら、めくる前に坊主宣言！"}
        playerCount={2}
        playerOptions={[2]}
        extra={
          <div className="flex justify-center gap-4">
            {(["殿", "姫", "坊主"] as const).map(kind => (
              <div key={kind} className="text-center text-xs">
                <div className="mx-auto mb-1 size-16"><Portrait kind={kind} /></div>
                <strong>{en ? englishLabel(kind) : kind}</strong>
                <p className="text-fg-muted">{kind === "殿" ? (en ? "2 points" : "2点") : kind === "姫" ? (en ? "3 + pot" : "3点＋回収") : (en ? "Lose half" : "半分失う")}</p>
              </div>
            ))}
          </div>
        }
        onPlayerCount={() => {}}
        onStart={start}
      />
    );
  }

  const { player, scores, outcome, calling, open } = game;
  const over = finished(game);
  const draw = scores[0] === scores[1];
  const next = outcome ? advance(game) : null;
  const action = calling
    ? (en ? "Pick the monk" : "坊主だと思う札を選ぶ")
    : open.length
      ? (en ? "Find the matching crest" : "同じ紋をもう1枚")
      : canCall(game) ? (en ? "Flip a card or call a monk" : "1枚めくるか、坊主宣言") : (en ? "Flip a card" : "1枚めくる");

  return (
    <div className="mx-auto max-w-md space-y-3">
      {over ? (
        <ResultPanel
          variant="inline"
          winners={draw ? [0, 1] : [scores[0] > scores[1] ? 0 : 1]}
          draw={draw}
          onReplay={start}
        />
      ) : (
        <TurnBanner
          playerIndex={player}
          playerLabel={localSeatLabel(player)}
          action={outcome ? undefined : action}
          notice={en ? outcome?.messageEn : outcome?.message}
        />
      )}

      <div className="flex items-center gap-2 text-center text-xs tabular-nums">
        {scores.map((score, i) => {
          const style = getPlayerTurnStyle(i);
          return (
            <div key={i} className={`flex-1 rounded-lg border py-1 ${style.sectionBorder} ${style.sectionBg} ${i === 1 ? "order-last" : ""}`}>
              <strong className={style.label}>{en ? englishLabel(localSeatLabel(i)) : localSeatLabel(i)}　{score}{en ? " pts" : "点"}</strong>
              <p className="text-fg-muted">{en ? `Calls left: ${game.calls[i]}` : `宣言 残り${game.calls[i]}回`}</p>
            </div>
          );
        })}
        <div className="text-fg-muted">{en ? "Pot" : "捨て場"}<p className="font-bold text-fg">{game.pot}{en ? " pts" : "点"}</p></div>
      </div>

      <div data-board className="grid grid-cols-5 gap-1.5 rounded-2xl border border-surface-border bg-surface-base p-2">
        {game.cards.map((card, i) => {
          if (!card) return <div key={i} className="aspect-[4/5] rounded-lg border border-dashed border-surface-border" />;
          const visible = open.includes(i) || over;
          const kind = role(card);
          return (
            <button
              key={i}
              type="button"
              aria-label={en ? `Card ${i + 1}, ${visible ? (card === "坊主" ? "Monk" : `${englishLabel(kind)}, ${englishLabel(card)}`) : "face down"}` : `${i + 1}番・${visible ? (card === "坊主" ? card : kind + "・" + card) : "伏せ札"}`}
              disabled={visible || !!outcome}
              onClick={() => setGame(reveal(game, i))}
              className={`relative grid aspect-[4/5] min-h-11 min-w-11 place-items-center rounded-lg border bg-surface-raised focus-visible:ring-2 focus-visible:ring-accent enabled:hover:border-accent ${visible || calling ? "border-accent" : "border-surface-border"}`}
            >
              <MonkCard card={visible ? card : null} number={i + 1} />
            </button>
          );
        })}
      </div>

      {!over && (
        <div className="flex min-h-11 justify-center">
          {next ? (
            <button type="button" className="btn-primary btn-md min-h-11" onClick={() => setGame(next)}>
              {finished(next) ? (en ? "See results" : "結果を見る") : outcome?.again ? (en ? "Go again" : "もう一手") : (en ? "Pass turn" : "交代する")}
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary btn-md min-h-11 disabled:opacity-50"
              disabled={!canCall(game)}
              aria-pressed={calling}
              onClick={() => setGame({ ...game, calling: !calling })}
            >
              {calling ? (en ? "Cancel call" : "宣言を取り消す") : (en ? "Call the Monk" : "坊主宣言")}
            </button>
          )}
        </div>
      )}
      <div className="space-y-1 text-center text-xs leading-relaxed text-fg-muted">
        <p>{en ? "Lord +2. Princess +3 and up to 3 from the pot." : "殿は2点。姫は3点と捨て場から最大3点。"}</p>
        <p>{en ? "Monk: lose half your points, rounded up." : "坊主は得点の半分（切り上げ）を捨て場へ。"}</p>
        <p>{en ? "Call: +3 if right. If wrong, your opponent gets 2." : "宣言は当たれば3点、外すと相手に2点。"}</p>
      </div>
    </div>
  );
}

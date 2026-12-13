"use client";

import { useCallback, useState } from "react";
import { localSeatLabel } from "@/lib/local-seat-label";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  advance, canCall, finished, reveal, role, startMemory, type MemoryGame,
} from "@/lib/play/monk-memory";
import { usePlayPage } from "./PlayPageContext";
import { usePlaySetupNavigation } from "./usePlaySetupNavigation";
import { ResultPanel } from "./shared/ResultPanel";
import { SetupPanel } from "./shared/SetupPanel";
import { TurnBanner } from "./shared/TurnBanner";

export function MonkMemoryGame() {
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
        title="坊主と姫の記憶戦"
        description="同じ紋の札をそろえよう。坊主の場所が読めたら、めくる前に坊主宣言！"
        playerCount={2}
        playerOptions={[2]}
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
    ? "坊主だと思う札を選ぶ"
    : open.length
      ? "同じ紋をもう1枚"
      : canCall(game) ? "1枚めくるか、坊主宣言" : "1枚めくる";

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
          notice={outcome?.message}
        />
      )}

      <div className="flex items-center gap-2 text-center text-xs tabular-nums">
        {scores.map((score, i) => {
          const style = getPlayerTurnStyle(i);
          return (
            <div key={i} className={`flex-1 rounded-lg border py-1 ${style.sectionBorder} ${style.sectionBg} ${i === 1 ? "order-last" : ""}`}>
              <strong className={style.label}>{localSeatLabel(i)}　{score}点</strong>
              <p className="text-fg-muted">宣言 残り{game.calls[i]}回</p>
            </div>
          );
        })}
        <div className="text-fg-muted">捨て場<p className="font-bold text-fg">{game.pot}点</p></div>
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
              aria-label={`${i + 1}番・${visible ? (card === "坊主" ? card : kind + "・" + card) : "伏せ札"}`}
              disabled={visible || !!outcome}
              onClick={() => setGame(reveal(game, i))}
              className={`relative grid aspect-[4/5] min-h-11 min-w-11 place-items-center rounded-lg border bg-surface-raised focus-visible:ring-2 focus-visible:ring-accent enabled:hover:border-accent ${visible || calling ? "border-accent" : "border-surface-border"}`}
            >
              {visible ? (
                <span className={`font-serif font-bold ${kind === "姫" ? "text-accent" : "text-fg"}`}>
                  {card !== "坊主" && <span className="block text-xs">{kind}</span>}
                  <span className="text-xl sm:text-2xl">{card}</span>
                </span>
              ) : (
                <span className="absolute inset-1 grid place-items-center rounded border border-surface-border bg-surface-overlay text-fg-muted">
                  <span className="grid size-8 place-items-center rounded-full border border-current font-display text-sm">{i + 1}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!over && (
        <div className="flex min-h-11 justify-center">
          {next ? (
            <button type="button" className="btn-primary btn-md min-h-11" onClick={() => setGame(next)}>
              {finished(next) ? "結果を見る" : outcome?.again ? "もう一手" : "交代する"}
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary btn-md min-h-11 disabled:opacity-50"
              disabled={!canCall(game)}
              aria-pressed={calling}
              onClick={() => setGame({ ...game, calling: !calling })}
            >
              {calling ? "宣言を取り消す" : "坊主宣言"}
            </button>
          )}
        </div>
      )}
      <div className="space-y-1 text-center text-xs leading-relaxed text-fg-muted">
        <p>殿は2点。姫は3点と捨て場から最大3点。</p>
        <p>坊主は得点の半分（切り上げ）を捨て場へ。</p>
        <p>宣言は当たれば3点、外すと相手に2点。</p>
      </div>
    </div>
  );
}

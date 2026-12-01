"use client";

import { useCallback, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import { LIMIT, SIZE, applyBrandubhMove, brandubhMoves, initialBrandubh, isEscape, THRONE } from "@/lib/play/brandubh";

const LABELS = ["攻め側", "守り側"];
const REASONS = {
  escape: "王が四隅の脱出マスに到達しました。",
  "king-captured": "王が捕獲されました。",
  blocked: "次の手番で動かせる駒がありません。",
  limit: "200手に達しました。",
};

export function BrandubhGame() {
  const { recordLocalPlay } = usePlayPage();
  const [state, setState] = useState(initialBrandubh);
  const [started, setStarted] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const backToSetup = useCallback(() => setStarted(false), []);
  usePlaySetupNavigation(!started, backToSetup);

  function startGame() {
    recordLocalPlay();
    setState(initialBrandubh());
    setSelected(null);
    setStarted(true);
  }

  const targets = new Set(
    selected === null ? [] : brandubhMoves(state, selected).map(({ to }) => to)
  );

  function selectCell(index: number) {
    if (selected !== null && targets.has(index)) {
      setState(applyBrandubhMove(state, { from: selected, to: index }));
      setSelected(null);
    } else if (state.board[index]?.player === state.current) {
      setSelected(selected === index ? null : index);
    }
  }

  if (!started) {
    return (
      <PlaySetupCard title="タフル" description="王を四隅へ逃がす守り側と、王の捕獲を狙う攻め側に分かれて遊ぶ伝統ゲーム。">
        <button className="btn-primary btn-lg" type="button" onClick={startGame}>ゲーム開始</button>
      </PlaySetupCard>
    );
  }

  const { current, result } = state;
  return (
    <div className="mx-auto max-w-lg space-y-3">
      {result ? (
        <ResultPanel
          variant="inline"
          winners={result.winner === null ? [] : [result.winner]}
          winnersLabel={result.winner === null ? undefined : LABELS[result.winner]}
          draw={result.winner === null}
          details={<p className="text-fg-muted">{REASONS[result.reason]}</p>}
          onReplay={startGame}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={current}
          playerLabel={LABELS[current]}
          stats={`${state.ply}/${LIMIT}手`}
          action={selected === null ? "駒を選択" : "移動先を選択"}
        />
      )}
      <p className="text-sm text-fg-muted">攻め側：攻　守り側：王・守　◇：脱出マス　◆：玉座</p>
      <div className="overflow-x-auto rounded-lg border border-surface-border" role="group" aria-label="盤面">
        <div className="grid min-w-[308px] grid-cols-7">
          {state.board.map((piece, index) => {
            const target = targets.has(index);
            const row = Math.floor(index / SIZE);
            const col = index % SIZE;
            const player = piece?.player ?? null;
            const style = player === null ? null : getPlayerTurnStyle(player);
            const mark = piece ? (piece.king ? "王" : player === 0 ? "攻" : "守") : isEscape(index) ? "◇" : index === THRONE ? "◆" : "";
            const label = piece ? `${LABELS[piece.player]}の${piece.king ? "王" : "兵"}` : isEscape(index) ? "脱出マス" : index === THRONE ? "玉座" : "空き";
            return (
              <button
                key={index}
                type="button"
                disabled={result !== null}
                aria-pressed={selected === index}
                aria-label={`${row + 1}行${col + 1}列、${label}${target ? "、移動先" : ""}`}
                onClick={() => selectCell(index)}
                className={`relative grid aspect-square min-h-11 min-w-11 place-items-center border border-surface-border focus-visible:z-10 ${
                  selected === index ? "bg-accent/25 ring-2 ring-inset ring-accent" :
                  target ? "bg-accent/15" : (row + col) % 2 === 0 ? "bg-surface" : "bg-surface-raised"
                }`}
              >
                {target ? <span aria-hidden className="absolute h-2 w-2 rounded-full bg-accent" /> : null}
                {mark && (
                  <span aria-hidden className={style ? `z-0 grid h-3/4 w-3/4 place-items-center rounded-md border font-bold ${style.sectionBorder} ${style.surface} ${style.label}` : "text-fg-subtle"}>
                    {mark}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

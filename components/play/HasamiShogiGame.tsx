"use client";

import { useCallback, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import { LIMIT, SIZE, applyHasamiShogiMove, hasamiShogiMoves, initialHasamiShogi } from "@/lib/play/hasami-shogi";

const LABELS = ["先手", "後手"];
const REASONS = {
  "capture-lead": "取った駒の差が5枚以上になりました。",
  blocked: "次の手番で動かせる駒がありません。",
  limit: "300手に達した時点の、取った駒の枚数で決着しました。",
};

export function HasamiShogiGame() {
  const { recordLocalPlay } = usePlayPage();
  const [state, setState] = useState(initialHasamiShogi);
  const [started, setStarted] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const backToSetup = useCallback(() => setStarted(false), []);
  usePlaySetupNavigation(!started, backToSetup);

  function startGame() {
    recordLocalPlay();
    setState(initialHasamiShogi());
    setSelected(null);
    setStarted(true);
  }

  const targets = new Set(
    selected === null ? [] : hasamiShogiMoves(state, selected).map(({ to }) => to)
  );

  function selectCell(index: number) {
    if (selected !== null && targets.has(index)) {
      setState(applyHasamiShogiMove(state, { from: selected, to: index }));
      setSelected(null);
    } else if (state.board[index] === state.current) {
      setSelected(selected === index ? null : index);
    }
  }

  if (!started) {
    return (
      <PlaySetupCard title="はさみ将棋" description="駒を縦横に滑らせ、相手の列を両端からはさむ2人用の伝統ゲーム。">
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
          stats={`${state.ply}/${LIMIT}手・取り ${state.captured[0]}対${state.captured[1]}`}
          action={selected === null ? "駒を選択" : "移動先を選択"}
        />
      )}
      <p className="text-sm text-fg-muted">先手：歩　後手：と</p>
      <div className="overflow-x-auto rounded-lg border border-surface-border" role="group" aria-label="盤面">
        <div className="grid min-w-[396px] grid-cols-9">
          {state.board.map((piece, index) => {
            const target = targets.has(index);
            const row = Math.floor(index / SIZE);
            const col = index % SIZE;
            const player = piece;
            const style = player === null ? null : getPlayerTurnStyle(player);
            const mark = piece === null ? "" : piece === 0 ? "歩" : "と";
            const label = player === null ? "空き" : LABELS[player];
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
      <p className="text-center text-xs text-fg-muted min-[450px]:hidden">盤面は横にスクロールできます。</p>
    </div>
  );
}

"use client";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useMemo, useState } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";
import {
  BOARD_ACTIONS_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import {
  CardBack,
  CardFace,
  CardSlot,
  fanMarginTop,
} from "@/components/play/shared/PlayingCardView";
import {
  applySpiderMove,
  canDealSpider,
  dealSpider,
  initialSpider,
  movableSpiderStarts,
  spiderWon,
  type SpiderState,
} from "@/lib/play/spider";
import { playSfx } from "@/hooks/useSfx";

type Phase = "idle" | "playing" | "game-over";
type Selection = { col: number; index: number } | null;

/** 列が10本あって幅が狭いので、表のカードは少し多めに見せて数字を読めるようにする */
const FAN_UP = 0.42;
const FAN_DOWN = 0.14;

function hasAnyMove(state: SpiderState): boolean {
  if (canDealSpider(state)) return true;
  for (let from = 0; from < 10; from++) {
    for (const index of movableSpiderStarts(state, from)) {
      for (let to = 0; to < 10; to++) {
        if (applySpiderMove(state, from, index, to)) return true;
      }
    }
  }
  return false;
}

export function SpiderGame() {
  const { recordLocalPlay } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("idle");
  const [state, setState] = useState<SpiderState>(initialSpider);
  const [history, setHistory] = useState<SpiderState[]>([]);
  const [selected, setSelected] = useState<Selection>(null);

  const startGame = useCallback(() => {
    recordLocalPlay();
    setState(initialSpider());
    setHistory([]);
    setSelected(null);
    setPhase("playing");
  }, [recordLocalPlay]);

  const commit = useCallback(
    (next: SpiderState) => {
      setHistory((h) => [...h, state]);
      setState(next);
      setSelected(null);
      if (spiderWon(next)) {
        playSfx("sparkle");
        setPhase("game-over");
      } else {
        playSfx(next.completed > state.completed ? "sparkle" : "card-pick", { volume: 0.8 });
      }
    },
    [state]
  );

  const validTargets = useMemo(() => {
    if (!selected) return new Set<number>();
    const targets = new Set<number>();
    for (let col = 0; col < 10; col++) {
      if (applySpiderMove(state, selected.col, selected.index, col)) targets.add(col);
    }
    return targets;
  }, [selected, state]);

  /** 列（カードまたは空き）をタップ：移動先ならそこへ、そうでなければ選び直す */
  const onColumn = useCallback(
    (col: number, index: number | null) => {
      if (phase !== "playing") return;
      if (selected && validTargets.has(col)) {
        const next = applySpiderMove(state, selected.col, selected.index, col);
        if (next) {
          commit(next);
          return;
        }
      }
      if (selected && selected.col === col && selected.index === index) {
        setSelected(null);
        return;
      }
      if (index != null && movableSpiderStarts(state, col).includes(index)) {
        playSfx("select", { volume: 0.6 });
        setSelected({ col, index });
        return;
      }
      if (selected) playSfx("error", { volume: 0.5 });
      setSelected(null);
    },
    [phase, selected, validTargets, state, commit]
  );

  const onDeal = useCallback(() => {
    if (phase !== "playing") return;
    const next = dealSpider(state);
    if (!next) return;
    playSfx("flip", { volume: 0.7 });
    commit(next);
  }, [phase, state, commit]);

  const undo = useCallback(() => {
    if (!history.length || phase !== "playing") return;
    setState(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
  }, [history, phase]);

  const backToSetup = useCallback(() => setPhase("idle"), []);
  usePlaySetupNavigation(phase === "idle", backToSetup);

  const stuck = useMemo(() => phase === "playing" && !hasAnyMove(state), [phase, state]);

  if (phase === "idle") {
    return (
      <PlaySetupCard
        title="スパイダー"
        description="スペード1種類で遊ぶ10列のソリティア。KからAまで降順に13枚揃えた列は自動で取り除かれます。8組すべて取り除けばクリアです。"
      >
        <button type="button" onClick={startGame} className="btn-game">
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  const isGameOver = phase === "game-over";
  const dealsLeft = Math.floor(state.stock.length / 10);
  const hasEmpty = state.columns.some((c) => c.length === 0);

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && (
        <ResultPanel
          variant="inline"
          solo
          winners={[0]}
          onReplay={() => setPhase("idle")}
          details={<p className="text-fg-muted">8組の完成列をすべて取り除きました。</p>}
        />
      )}

      <p className="text-center text-sm text-fg-muted">
        完成 <span className="tabular-nums">{state.completed}</span>/8 · 配布 残り
        <span className="tabular-nums">{dealsLeft}</span>回
        {stuck ? " · 動かせるカードがありません" : ""}
      </p>

      <div data-board className={boardFrameClass("felt", "w-full max-w-4xl p-1.5 sm:p-4")}>
        <div className="grid min-h-56 grid-cols-10 gap-0.5 sm:gap-2">
          {state.columns.map((col, colIdx) => {
            const target = validTargets.has(colIdx);
            if (col.length === 0) {
              return (
                <button
                  key={colIdx}
                  type="button"
                  disabled={isGameOver}
                  onClick={() => onColumn(colIdx, null)}
                  aria-label={`${colIdx + 1}列目（空き）`}
                  className="block self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:rounded-lg"
                >
                  <CardSlot target={target} />
                </button>
              );
            }
            return (
              <div key={colIdx} className="flex flex-col">
                {col.map((cell, rowIdx) => {
                  const prevUp = rowIdx > 0 && col[rowIdx - 1].faceUp;
                  const isSel = selected?.col === colIdx && rowIdx >= selected.index;
                  const isLast = rowIdx === col.length - 1;
                  return (
                    <button
                      key={cell.card.id}
                      type="button"
                      disabled={isGameOver}
                      onClick={() => onColumn(colIdx, cell.faceUp ? rowIdx : null)}
                      aria-label={
                        cell.faceUp
                          ? `${colIdx + 1}列目 ${cell.card.rank}`
                          : `${colIdx + 1}列目 裏向き`
                      }
                      style={rowIdx > 0 ? { marginTop: fanMarginTop(prevUp ? FAN_UP : FAN_DOWN) } : undefined}
                      className="relative block rounded-md focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:rounded-lg"
                    >
                      {cell.faceUp ? (
                        <CardFace
                          card={cell.card}
                          selected={isSel}
                          target={target && isLast}
                          rankOnlyOnMobile
                        />
                      ) : (
                        <CardBack />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className={BOARD_ACTIONS_CLASS}>
        <button
          type="button"
          onClick={onDeal}
          disabled={!canDealSpider(state) || isGameOver}
          className="btn-primary btn-md min-h-11 disabled:opacity-40"
        >
          配布する（残り{dealsLeft}回）
        </button>
        <button
          type="button"
          onClick={undo}
          disabled={!history.length || isGameOver}
          className="btn-secondary btn-md min-h-11 disabled:opacity-40"
        >
          1手戻す
        </button>
        <button type="button" onClick={startGame} className="btn-secondary btn-md min-h-11">
          配り直す
        </button>
      </div>
      <p className="text-center text-xs text-fg-subtle">
        {hasEmpty && state.stock.length
          ? "空いている列があると配布できません。"
          : "動かしたいカードをタップして選び、置き先の列をタップ。"}
      </p>
    </div>
  );
}

"use client";

import { useEnglish } from "@/hooks/useEnglish";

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
  FeltSheen,
  fanMarginTop,
} from "@/components/play/shared/PlayingCardView";
import {
  SoloHud,
  formatElapsed,
  useElapsedSeconds,
} from "@/components/play/shared/SoloHud";
import type { PlayingCard } from "@/lib/play/cards";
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
const FAN_DOWN = 0.13;
/** 隅の数字（カード幅比 %）。列が細いので大きめ */
const INDEX_SIZE = 34;

const SLOT_BUTTON =
  "block rounded-[9%/6.5%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

const COMPLETED_KING: PlayingCard = { id: "done-K", suit: "spade", rank: "K" };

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
  const en = useEnglish();
  const { recordLocalPlay } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("idle");
  const [state, setState] = useState<SpiderState>(initialSpider);
  const [history, setHistory] = useState<SpiderState[]>([]);
  const [selected, setSelected] = useState<Selection>(null);
  const [round, setRound] = useState(0);
  const elapsed = useElapsedSeconds(phase === "playing", round);

  const startGame = useCallback(() => {
    recordLocalPlay();
    setState(initialSpider());
    setHistory([]);
    setSelected(null);
    setRound((r) => r + 1);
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
    if (!next) {
      playSfx("error", { volume: 0.5 });
      return;
    }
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
        title={en ? "Spider Solitaire" : "スパイダー"}
        description={en ? "Play with spades only. Build eight runs from king to ace. Each complete run clears automatically." : "スペード1種類で遊ぶ10列のソリティア。KからAまで順に13枚そろうと、その13枚が自動で取り除かれます。8組すべて取り除けばクリアです。"}
      >
        <button type="button" onClick={startGame} className="btn-game">
          {en ? "Start game" : "ゲーム開始"}
        </button>
      </PlaySetupCard>
    );
  }

  const isGameOver = phase === "game-over";
  const dealsLeft = Math.floor(state.stock.length / 10);
  const hasEmpty = state.columns.some((c) => c.length === 0);
  const canDeal = canDealSpider(state) && !isGameOver;

  let notice: string | undefined;
  if (stuck) notice = (en ? "No moves left. Try Undo or New deal." : "動かせるカードがありません。「1手戻す」か「配り直す」で続けられます");
  else if (hasEmpty && dealsLeft > 0) notice = (en ? "Fill empty columns before dealing." : "空いている列があると山札を配れません");

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && (
        <ResultPanel
          variant="inline"
          solo
          winners={[0]}
          onReplay={startGame}
          details={
            <p className="text-fg-muted">
              {en ? `Cleared all eight runs in ${formatElapsed(elapsed)} (${history.length} moves).` : `${formatElapsed(elapsed)}・${history.length}手で8組の完成列をすべて取り除きました。`}
            </p>
          }
        />
      )}

      <SoloHud
        stats={[
          { label: en ? "Time" : "時間", value: formatElapsed(elapsed) },
          { label: en ? "Moves" : "手数", value: String(history.length) },
          { label: (en ? "Runs" : "完成"), value: `${state.completed}/8` },
        ]}
        notice={notice}
      />

      <div data-board className={boardFrameClass("felt", "w-full max-w-4xl p-1.5 sm:p-4")}>
        <FeltSheen />
        {/* 上段：完成した列（左）と山札（右）。列と同じ10等分のグリッドに載せる */}
        <div className="relative grid grid-cols-10 gap-0.5 sm:gap-2">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} aria-hidden className="opacity-90">
              {i < state.completed ? (
                <CardFace card={COMPLETED_KING} indexSize={INDEX_SIZE} />
              ) : (
                <CardSlot />
              )}
            </div>
          ))}
          <div aria-hidden />
          <button
            type="button"
            onClick={onDeal}
            disabled={!canDeal}
            aria-label={(en ? `Deal from stock (${dealsLeft} left)` : `山札から配る（残り${dealsLeft}回）`)}
            className={`${SLOT_BUTTON} relative disabled:cursor-not-allowed`}
          >
            {dealsLeft === 0 ? (
              <CardSlot />
            ) : (
              <>
                {Array.from({ length: dealsLeft - 1 }, (_, i) => (
                  <span
                    key={i}
                    className="absolute inset-0"
                    style={{ transform: `translate(${-(dealsLeft - 1 - i) * 9}%, 0)` }}
                  >
                    <CardBack />
                  </span>
                ))}
                <span className={`relative block ${canDeal ? "" : "opacity-60"}`}>
                  <CardBack />
                </span>
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-1.5 text-[10px] font-bold tabular-nums text-white sm:text-xs">
                  ×{dealsLeft}
                </span>
              </>
            )}
          </button>
        </div>

        <div className="relative mt-3 grid min-h-56 grid-cols-10 gap-0.5 sm:mt-5 sm:gap-2">
          {state.columns.map((col, colIdx) => {
            const target = validTargets.has(colIdx);
            if (col.length === 0) {
              return (
                <button
                  key={colIdx}
                  type="button"
                  disabled={isGameOver}
                  onClick={() => onColumn(colIdx, null)}
                  aria-label={en ? `Column ${colIdx + 1}, empty` : `${colIdx + 1}列目（空き）`}
                  className={`${SLOT_BUTTON} self-start`}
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
                        cell.faceUp ? (en ? `Column ${colIdx + 1}, rank ${cell.card.rank}` : `${colIdx + 1}列目 ${cell.card.rank}`) : en ? `Column ${colIdx + 1}, face down` : `${colIdx + 1}列目 裏向き`
                      }
                      style={rowIdx > 0 ? { marginTop: fanMarginTop(prevUp ? FAN_UP : FAN_DOWN) } : undefined}
                      className={`${SLOT_BUTTON} relative focus-visible:z-10`}
                    >
                      {cell.faceUp ? (
                        <CardFace
                          card={cell.card}
                          selected={isSel}
                          target={target && isLast}
                          indexSize={INDEX_SIZE}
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
          disabled={!canDeal}
          className="btn-primary btn-md min-h-11 disabled:opacity-40"
        >
          {en ? `Deal (${dealsLeft} left)` : `山札を配る（残り${dealsLeft}回）`}
        </button>
        <button
          type="button"
          onClick={undo}
          disabled={!history.length || isGameOver}
          className="btn-secondary btn-md min-h-11 disabled:opacity-40"
        >
          {en ? "Undo" : "1手戻す"}
        </button>
        <button type="button" onClick={startGame} className="btn-secondary btn-md min-h-11">
          {en ? "New deal" : "配り直す"}
        </button>
      </div>
      <p className="text-center text-xs text-fg-subtle">
        {en ? "Tap a card, then a column to move it. Tap the stock at the top right to deal." : "動かしたいカードを選んでから、置きたい列をタップします。右上の山札をタップしてもカードを配れます。"}
      </p>
    </div>
  );
}

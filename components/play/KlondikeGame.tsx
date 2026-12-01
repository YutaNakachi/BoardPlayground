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
import { SUIT_SYMBOL, type Suit } from "@/lib/play/cards";
import {
  applyKlondikeMove,
  autoFoundationKlondike,
  drawKlondike,
  initialKlondike,
  klondikeWon,
  sendToFoundationKlondike,
  type KlondikeSource,
  type KlondikeState,
  type KlondikeTarget,
} from "@/lib/play/klondike";
import { playSfx } from "@/hooks/useSfx";

type Phase = "idle" | "playing" | "game-over";
type Selection = KlondikeSource | null;

const SUITS: Suit[] = ["spade", "heart", "diamond", "club"];

/** 重ねたカードの見える幅（カード幅に対する比率）。表は数字が読める幅、裏は詰める */
const FAN_UP = 0.3;
const FAN_DOWN = 0.12;

function sameSource(a: Selection, b: KlondikeSource): boolean {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === "tableau" && b.kind === "tableau") return a.col === b.col && a.from === b.from;
  return true;
}

function foundationCount(state: KlondikeState): number {
  return SUITS.reduce((n, s) => n + state.foundations[s].length, 0);
}

export function KlondikeGame() {
  const { recordLocalPlay } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("idle");
  const [state, setState] = useState<KlondikeState>(initialKlondike);
  const [history, setHistory] = useState<KlondikeState[]>([]);
  const [selected, setSelected] = useState<Selection>(null);

  const startGame = useCallback(() => {
    recordLocalPlay();
    setState(autoFoundationKlondike(initialKlondike()));
    setHistory([]);
    setSelected(null);
    setPhase("playing");
  }, [recordLocalPlay]);

  const commit = useCallback(
    (next: KlondikeState) => {
      const auto = autoFoundationKlondike(next);
      const before = foundationCount(state);
      setHistory((h) => [...h, state]);
      setState(auto);
      setSelected(null);
      if (klondikeWon(auto)) {
        playSfx("sparkle");
        setPhase("game-over");
      } else {
        playSfx(foundationCount(auto) > before ? "sparkle" : "card-pick", { volume: 0.8 });
      }
    },
    [state]
  );

  const tryMove = useCallback(
    (target: KlondikeTarget): boolean => {
      if (!selected || phase !== "playing") return false;
      const next = applyKlondikeMove(state, selected, target);
      if (!next) return false;
      commit(next);
      return true;
    },
    [selected, phase, state, commit]
  );

  /** カードをタップ：選択 → 移動先、同じカードをもう一度で組札へ */
  const onSource = useCallback(
    (source: KlondikeSource, asTarget?: KlondikeTarget) => {
      if (phase !== "playing") return;
      if (selected && sameSource(selected, source)) {
        const sent = sendToFoundationKlondike(state, source);
        if (sent) commit(sent);
        else setSelected(null);
        return;
      }
      if (selected && asTarget && tryMove(asTarget)) return;
      playSfx("select", { volume: 0.6 });
      setSelected(source);
    },
    [phase, selected, state, commit, tryMove]
  );

  const onDraw = useCallback(() => {
    if (phase !== "playing") return;
    if (!state.stock.length && !state.waste.length) return;
    setHistory((h) => [...h, state]);
    setState(autoFoundationKlondike(drawKlondike(state)));
    setSelected(null);
    playSfx("flip", { volume: 0.7 });
  }, [phase, state]);

  const undo = useCallback(() => {
    if (!history.length || phase !== "playing") return;
    setState(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
  }, [history, phase]);

  const wasteTop = state.waste.length ? state.waste[state.waste.length - 1] : null;

  const highlights = useMemo(() => {
    if (!selected) return new Set<string>();
    const keys = new Set<string>();
    for (const suit of SUITS) {
      if (applyKlondikeMove(state, selected, { kind: "foundation", suit })) keys.add(`f-${suit}`);
    }
    for (let col = 0; col < 7; col++) {
      if (applyKlondikeMove(state, selected, { kind: "tableau", col })) keys.add(`t-${col}`);
    }
    return keys;
  }, [selected, state]);

  const backToSetup = useCallback(() => setPhase("idle"), []);
  usePlaySetupNavigation(phase === "idle", backToSetup);

  if (phase === "idle") {
    return (
      <PlaySetupCard
        title="クロンダイク"
        description="7列の場札と4つの組札で遊ぶ1人用ソリティア。山札は1枚ずつめくります。4つの組札をAからKまで揃えればクリアです。"
      >
        <button type="button" onClick={startGame} className="btn-game">
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  const isGameOver = phase === "game-over";
  const stockEmpty = state.stock.length === 0;
  const canRecycle = stockEmpty && state.waste.length > 0;

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && (
        <ResultPanel
          variant="inline"
          solo
          winners={[0]}
          onReplay={() => setPhase("idle")}
          details={<p className="text-fg-muted">4つの組札をすべて完成させました。</p>}
        />
      )}

      <p className="text-center text-sm text-fg-muted">
        組札 <span className="tabular-nums">{foundationCount(state)}</span>/52 · 山札{" "}
        <span className="tabular-nums">{state.stock.length}</span>枚
      </p>

      <div data-board className={boardFrameClass("felt", "w-full max-w-2xl p-2 sm:p-4")}>
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onDraw}
            disabled={isGameOver || (stockEmpty && !canRecycle)}
            aria-label={
              stockEmpty
                ? canRecycle
                  ? "捨て札を山札に戻す"
                  : "山札なし"
                : `山札をめくる（残り${state.stock.length}枚）`
            }
            className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:rounded-lg"
          >
            {stockEmpty ? (
              <CardSlot label={canRecycle ? "↻" : ""} />
            ) : (
              <CardBack />
            )}
          </button>
          <button
            type="button"
            disabled={!wasteTop || isGameOver}
            onClick={() => onSource({ kind: "waste" })}
            aria-label={wasteTop ? "捨て札" : "捨て札なし"}
            className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:rounded-lg"
          >
            {wasteTop ? (
              <CardFace card={wasteTop} selected={selected?.kind === "waste"} />
            ) : (
              <CardSlot />
            )}
          </button>
          <div aria-hidden />
          {SUITS.map((suit) => {
            const pile = state.foundations[suit];
            const top = pile.length ? pile[pile.length - 1] : null;
            return (
              <button
                key={suit}
                type="button"
                disabled={isGameOver}
                onClick={() => tryMove({ kind: "foundation", suit })}
                aria-label={`組札 ${SUIT_SYMBOL[suit]}（${pile.length}枚）`}
                className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:rounded-lg"
              >
                {top ? (
                  <CardFace card={top} target={highlights.has(`f-${suit}`)} />
                ) : (
                  <CardSlot label={SUIT_SYMBOL[suit]} target={highlights.has(`f-${suit}`)} />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid min-h-48 grid-cols-7 gap-1 sm:mt-4 sm:gap-2">
          {state.tableau.map((col, colIdx) => {
            const target = highlights.has(`t-${colIdx}`);
            if (col.length === 0) {
              return (
                <button
                  key={colIdx}
                  type="button"
                  disabled={isGameOver}
                  onClick={() => tryMove({ kind: "tableau", col: colIdx })}
                  aria-label={`${colIdx + 1}列目（空き）`}
                  className="block self-start rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:rounded-lg"
                >
                  <CardSlot label="K" target={target} />
                </button>
              );
            }
            return (
              <div key={colIdx} className="flex flex-col">
                {col.map((cell, rowIdx) => {
                  const prevUp = rowIdx > 0 && col[rowIdx - 1].faceUp;
                  const source: KlondikeSource = { kind: "tableau", col: colIdx, from: rowIdx };
                  const isSel =
                    selected?.kind === "tableau" &&
                    selected.col === colIdx &&
                    rowIdx >= selected.from;
                  const isLast = rowIdx === col.length - 1;
                  return (
                    <button
                      key={cell.card.id}
                      type="button"
                      disabled={isGameOver || (!cell.faceUp && !selected)}
                      onClick={() => {
                        if (!cell.faceUp) {
                          tryMove({ kind: "tableau", col: colIdx });
                          return;
                        }
                        onSource(source, { kind: "tableau", col: colIdx });
                      }}
                      aria-label={
                        cell.faceUp
                          ? `${colIdx + 1}列目 ${SUIT_SYMBOL[cell.card.suit]}${cell.card.rank}`
                          : `${colIdx + 1}列目 裏向き`
                      }
                      style={rowIdx > 0 ? { marginTop: fanMarginTop(prevUp ? FAN_UP : FAN_DOWN) } : undefined}
                      className="relative block rounded-md focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:rounded-lg"
                    >
                      {cell.faceUp ? (
                        <CardFace card={cell.card} selected={isSel} target={target && isLast} />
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
        カードをタップして選び、置き先をタップ。選んだカードをもう一度タップすると組札へ送ります。
      </p>
    </div>
  );
}

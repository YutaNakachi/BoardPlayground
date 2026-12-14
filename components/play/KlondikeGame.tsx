"use client";

import { useEnglish } from "@/hooks/useEnglish";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { SUIT_SYMBOL, type Suit } from "@/lib/play/cards";
import {
  applyKlondikeMove,
  autoCompleteStepKlondike,
  autoFoundationKlondike,
  drawKlondike,
  initialKlondike,
  klondikeCanAutoComplete,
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
const FAN_UP = 0.32;
const FAN_DOWN = 0.12;
const AUTO_STEP_MS = 110;

const SLOT_BUTTON =
  "block rounded-[9%/6.5%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

function sameSource(a: Selection, b: KlondikeSource): boolean {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === "tableau" && b.kind === "tableau") return a.col === b.col && a.from === b.from;
  return true;
}

function foundationCount(state: KlondikeState): number {
  return SUITS.reduce((n, s) => n + state.foundations[s].length, 0);
}

export function KlondikeGame() {
  const en = useEnglish();
  const { recordLocalPlay } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("idle");
  const [state, setState] = useState<KlondikeState>(initialKlondike);
  const [history, setHistory] = useState<KlondikeState[]>([]);
  const [selected, setSelected] = useState<Selection>(null);
  const [round, setRound] = useState(0);
  const [autoRunning, setAutoRunning] = useState(false);
  const elapsed = useElapsedSeconds(phase === "playing", round);

  const startGame = useCallback(() => {
    recordLocalPlay();
    setState(autoFoundationKlondike(initialKlondike()));
    setHistory([]);
    setSelected(null);
    setAutoRunning(false);
    setRound((r) => r + 1);
    setPhase("playing");
  }, [recordLocalPlay]);

  const finish = useCallback((next: KlondikeState) => {
    if (klondikeWon(next)) {
      playSfx("sparkle");
      setAutoRunning(false);
      setPhase("game-over");
      return true;
    }
    return false;
  }, []);

  const commit = useCallback(
    (next: KlondikeState) => {
      const auto = autoFoundationKlondike(next);
      const before = foundationCount(state);
      setHistory((h) => [...h, state]);
      setState(auto);
      setSelected(null);
      if (!finish(auto)) {
        playSfx(foundationCount(auto) > before ? "sparkle" : "card-pick", { volume: 0.8 });
      }
    },
    [state, finish]
  );

  // 自動仕上げ：1枚ずつ組札へ送る
  useEffect(() => {
    if (!autoRunning || phase !== "playing") return;
    const id = window.setTimeout(() => {
      const next = autoCompleteStepKlondike(state);
      if (!next) {
        setAutoRunning(false);
        return;
      }
      setState(next);
      if (!finish(next)) playSfx("card-pick", { volume: 0.5 });
    }, AUTO_STEP_MS);
    return () => window.clearTimeout(id);
  }, [autoRunning, phase, state, finish]);

  const tryMove = useCallback(
    (target: KlondikeTarget): boolean => {
      if (!selected || phase !== "playing" || autoRunning) return false;
      const next = applyKlondikeMove(state, selected, target);
      if (!next) return false;
      commit(next);
      return true;
    },
    [selected, phase, autoRunning, state, commit]
  );

  /** カードをタップ：選択 → 移動先、同じカードをもう一度で組札へ */
  const onSource = useCallback(
    (source: KlondikeSource, asTarget?: KlondikeTarget) => {
      if (phase !== "playing" || autoRunning) return;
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
    [phase, autoRunning, selected, state, commit, tryMove]
  );

  const onDraw = useCallback(() => {
    if (phase !== "playing" || autoRunning) return;
    if (!state.stock.length && !state.waste.length) return;
    setHistory((h) => [...h, state]);
    setState(autoFoundationKlondike(drawKlondike(state)));
    setSelected(null);
    playSfx("flip", { volume: 0.7 });
  }, [phase, autoRunning, state]);

  const undo = useCallback(() => {
    if (!history.length || phase !== "playing" || autoRunning) return;
    setState(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
  }, [history, phase, autoRunning]);

  const wasteTop = state.waste.length ? state.waste[state.waste.length - 1] : null;
  const wasteUnder = state.waste.length > 1 ? state.waste[state.waste.length - 2] : null;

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
        title={en ? "Klondike Solitaire" : "クロンダイク"}
        description={en ? "Draw one card at a time. Build all four foundations from ace to king, one suit per pile." : "7列の場札と4つの組札で遊ぶ1人用ソリティア。山札は1枚ずつめくります。4つの組札をAからKまで揃えればクリアです。"}
      >
        <button type="button" onClick={startGame} className="btn-game">
          {en ? "Start game" : "ゲーム開始"}
        </button>
      </PlaySetupCard>
    );
  }

  const isGameOver = phase === "game-over";
  const stockEmpty = state.stock.length === 0;
  const canRecycle = stockEmpty && state.waste.length > 0;
  const canAutoComplete = !isGameOver && !autoRunning && klondikeCanAutoComplete(state);
  const done = foundationCount(state);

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
              {en ? `Completed all four foundations in ${formatElapsed(elapsed)} (${history.length} moves).` : `${formatElapsed(elapsed)}・${history.length}手で4つの組札をすべて完成させました。`}
            </p>
          }
        />
      )}

      <SoloHud
        stats={[
          { label: en ? "Time" : "時間", value: formatElapsed(elapsed) },
          { label: en ? "Moves" : "手数", value: String(history.length) },
          { label: (en ? "Foundations" : "組札"), value: `${done}/52` },
        ]}
        notice={canAutoComplete ? (en ? "All cards are face up. Tap Auto-finish to win." : "すべて表になりました。「自動で仕上げる」でクリアできます") : undefined}
      />

      <div data-board className={boardFrameClass("felt", "w-full max-w-2xl p-2 sm:p-4")}>
        <FeltSheen />
        <div className="relative grid grid-cols-7 gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onDraw}
            disabled={isGameOver || autoRunning || (stockEmpty && !canRecycle)}
            aria-label={
              stockEmpty
                ? canRecycle
                  ? (en ? "Recycle waste into stock" : "捨て札を山札に戻す")
                  : (en ? "Empty stock" : "山札なし")
                : (en ? `Draw from stock (${state.stock.length} left)` : `山札をめくる（残り${state.stock.length}枚）`)
            }
            className={`${SLOT_BUTTON} relative`}
          >
            {stockEmpty ? (
              <CardSlot label={canRecycle ? "↻" : ""} />
            ) : (
              <>
                {state.stock.length > 1 && (
                  <span className="absolute inset-0 translate-x-[4%] translate-y-[3%]">
                    <CardBack />
                  </span>
                )}
                <span className="relative block">
                  <CardBack />
                </span>
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-1.5 text-[10px] font-bold tabular-nums text-white sm:text-xs">
                  {state.stock.length}
                </span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={!wasteTop || isGameOver || autoRunning}
            onClick={() => onSource({ kind: "waste" })}
            aria-label={wasteTop ? (en ? `Waste: ${SUIT_SYMBOL[wasteTop.suit]}${wasteTop.rank}` : `捨て札 ${SUIT_SYMBOL[wasteTop.suit]}${wasteTop.rank}`) : (en ? "Empty waste" : "捨て札なし")}
            className={`${SLOT_BUTTON} relative`}
          >
            {wasteUnder && (
              <span className="absolute inset-0 -translate-x-[6%] -rotate-3 opacity-80">
                <CardFace card={wasteUnder} animate={false} />
              </span>
            )}
            {wasteTop ? (
              <span className="relative block">
                <CardFace key={wasteTop.id} card={wasteTop} selected={selected?.kind === "waste"} />
              </span>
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
                disabled={isGameOver || autoRunning}
                onClick={() => tryMove({ kind: "foundation", suit })}
                aria-label={(en ? `Foundation ${SUIT_SYMBOL[suit]} (${pile.length})` : `組札 ${SUIT_SYMBOL[suit]}（${pile.length}枚）`)}
                className={SLOT_BUTTON}
              >
                {top ? (
                  <CardFace key={top.id} card={top} target={highlights.has(`f-${suit}`)} />
                ) : (
                  <CardSlot label={SUIT_SYMBOL[suit]} target={highlights.has(`f-${suit}`)} />
                )}
              </button>
            );
          })}
        </div>

        <div className="relative mt-3 grid min-h-48 grid-cols-7 gap-1 sm:mt-5 sm:gap-2">
          {state.tableau.map((col, colIdx) => {
            const target = highlights.has(`t-${colIdx}`);
            if (col.length === 0) {
              return (
                <button
                  key={colIdx}
                  type="button"
                  disabled={isGameOver || autoRunning}
                  onClick={() => tryMove({ kind: "tableau", col: colIdx })}
                  aria-label={en ? `Column ${colIdx + 1}, empty` : `${colIdx + 1}列目（空き）`}
                  className={`${SLOT_BUTTON} self-start`}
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
                    selected?.kind === "tableau" && selected.col === colIdx && rowIdx >= selected.from;
                  const isLast = rowIdx === col.length - 1;
                  return (
                    <button
                      key={cell.card.id}
                      type="button"
                      disabled={isGameOver || autoRunning || (!cell.faceUp && !selected)}
                      onClick={() => {
                        if (!cell.faceUp) {
                          tryMove({ kind: "tableau", col: colIdx });
                          return;
                        }
                        onSource(source, { kind: "tableau", col: colIdx });
                      }}
                      aria-label={
                        cell.faceUp
                          ? (en ? `Column ${colIdx + 1}, ${SUIT_SYMBOL[cell.card.suit]}${cell.card.rank}` : `${colIdx + 1}列目 ${SUIT_SYMBOL[cell.card.suit]}${cell.card.rank}`)
                          : en ? `Column ${colIdx + 1}, face down` : `${colIdx + 1}列目 裏向き`
                      }
                      style={rowIdx > 0 ? { marginTop: fanMarginTop(prevUp ? FAN_UP : FAN_DOWN) } : undefined}
                      className={`${SLOT_BUTTON} relative focus-visible:z-10`}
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
        {canAutoComplete && (
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setHistory((h) => [...h, state]);
              setAutoRunning(true);
            }}
            className="btn-primary btn-md min-h-11"
          >
            {en ? "Auto-finish" : "自動で仕上げる"}
          </button>
        )}
        <button
          type="button"
          onClick={undo}
          disabled={!history.length || isGameOver || autoRunning}
          className="btn-secondary btn-md min-h-11 disabled:opacity-40"
        >
          {en ? "Undo" : "1手戻す"}
        </button>
        <button type="button" onClick={startGame} className="btn-secondary btn-md min-h-11">
          {en ? "New deal" : "配り直す"}
        </button>
      </div>
      <p className="text-center text-xs text-fg-subtle">
        {en ? "Tap a card, then its destination. Tap the selected card again to send it to a foundation." : "カードをタップして選び、置き先をタップ。選んだカードをもう一度タップすると組札へ送ります。"}
      </p>
    </div>
  );
}

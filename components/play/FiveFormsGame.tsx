"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { FormCardView } from "@/components/play/five-forms/FormCardView";
import { FiveFormsPiece } from "@/components/play/five-forms/FiveFormsPiece";
import {
  FiveFormsCardSwapLayer,
  FiveFormsFxLayer,
  TempleMark,
  isFiveFormsFxTarget,
  useFiveFormsFx,
} from "@/components/play/five-forms/FiveFormsFx";
import { LocalCpuHumanSeatPicker } from "@/components/play/shared/LocalCpuHumanSeatPicker";
import { PlayModeLocalMatchTabs, type LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { PlaySetupCard, PlaySetupSection, setupPillClass } from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  BOARD_ACTIONS_CLASS,
  boardFrameClass,
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  LAST_MOVE_RING_CLASS,
  PIECE_IN_CLASS,
  SELECTED_RING_CLASS,
} from "@/components/play/shared/board-ui";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCpuTurnScheduler, useLocalCpuMatch, useStateRef } from "@/hooks/useLocalCpuMatch";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";
import { resolveOutcomeSfx } from "@/lib/sfx";
import { chooseMove } from "@/lib/play/five-forms/ai";
import {
  GOTE_TEMPLE,
  LIMIT,
  SENTE_TEMPLE,
  SIZE,
  applyFiveFormsMove,
  dealFiveForms,
  destinationsFor,
  getFormCard,
  hasAnyPlayMove,
  initialFiveForms,
  movablePieces,
  type DealResult,
  type FiveFormsState,
  type Move,
  type Player,
} from "@/lib/play/five-forms";

const LABELS = ["先手", "後手"] as const;
const UNOFFICIAL =
  "市販のボードゲームを参考にした、ボドパッ！独自の非公式プレイ版です。公式商品・権利者とは関係ありません。";
const REASONS = {
  capture: "相手の師範を取りました。",
  temple: "自分の師範を相手陣の門へ入れました。",
  limit: "200手に達したため引き分けです。",
} as const;

type LastPlay = { from: number; to: number } | null;

export function FiveFormsGame() {
  const { playMode, recordLocalPlay, setPlayMode } = usePlayPage();
  const [dealPreview, setDealPreview] = useState<DealResult>(() => dealFiveForms());
  const [{ state, lastPlay }, setPosition] = useState(() => ({
    state: initialFiveForms(dealPreview),
    lastPlay: null as LastPlay,
  }));
  const [started, setStarted] = useState(false);
  const [selectedCard, setSelectedCard] = useState<0 | 1 | null>(null);
  const [selectedPiece, setSelectedPiece] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [setupKind, setSetupKind] = useState<LocalMatchSetupKind>("pvp");

  const handSlotRefs = useRef<Partial<Record<string, HTMLElement | null>>>({});
  const sharedSlotRef = useRef<HTMLElement | null>(null);

  const { cpuDifficulty, setCpuDifficulty, cpuThinking, humanSeat, humanSeatPreference, setHumanSeatPreference, humanTurn, isCpuMatch, prepareLocalStart } =
    useLocalCpuMatch({
      mode: playMode.mode,
      setPlayMode,
      isOnline: false,
      localActive: started,
      gameOver: state.result !== null,
      turnPlayer: state.current,
    });

  const backToSetup = useCallback(() => {
    setStarted(false);
    setSelectedCard(null);
    setSelectedPiece(null);
    setNotice(null);
    setDealPreview(dealFiveForms());
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);
  usePlaySetupNavigation(!started, backToSetup);

  const stateRef = useStateRef(state);
  const applyMove = useCallback((snapshot: FiveFormsState, move: Move) => {
    setPosition((position) => {
      if (position.state !== snapshot) return position;
      const next = applyFiveFormsMove(snapshot, move);
      if (next === snapshot) return position;
      const last: LastPlay = move.type === "play" ? { from: move.from, to: move.to } : null;
      return { state: next, lastPlay: last };
    });
    setSelectedCard(null);
    setSelectedPiece(null);
    setNotice(null);
  }, []);

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef,
    chooseMove,
    applyMove,
  });

  function startGame() {
    recordLocalPlay();
    prepareLocalStart(setupKind);
    const deal = dealPreview;
    setPosition({ state: initialFiveForms(deal), lastPlay: null });
    setSelectedCard(null);
    setSelectedPiece(null);
    setNotice(null);
    setStarted(true);
    setDealPreview(dealFiveForms());
  }

  const slotApi = useMemo(
    () => ({
      hand: (player: Player, index: 0 | 1) => handSlotRefs.current[`${player}-${index}`] ?? null,
      shared: () => sharedSlotRef.current,
    }),
    []
  );

  const { fx, finale, cardSwap } = useFiveFormsFx(
    state.board,
    state.hands,
    state.shared,
    state.result,
    slotApi
  );

  const sfxCells = useMemo(
    () => state.board.map((cell) => (cell ? `${cell.player}-${cell.kind}` : null)),
    [state.board]
  );
  usePieceMoveSfx(sfxCells, {
    place: "wood-place",
    capture: "capture",
    slide: "slide",
    landDelayMs: fx?.slideMs ?? 0,
    captureStepMs: 120,
  });
  useSfxOnChange(state.result?.reason ?? null, (reason) => {
    if (reason === "limit") {
      playSfx("finish");
      return;
    }
    if (reason !== "capture" && reason !== "temple") return;
    const outcome = resolveOutcomeSfx({
      winners: state.result?.winner == null ? [] : [state.result.winner],
      draw: state.result?.winner == null,
      perspectiveSeat: isCpuMatch ? humanSeat : null,
    });
    playSfx(outcome, { delayMs: (fx?.slideMs ?? 0) + 80 });
  });

  const canPlay = hasAnyPlayMove(state);
  const pieceTargets = useMemo(() => {
    if (selectedCard === null || selectedPiece === null) return new Set<number>();
    return new Set(destinationsFor(state, selectedCard, selectedPiece));
  }, [selectedCard, selectedPiece, state]);
  const movable = useMemo(() => {
    if (selectedCard === null || !canPlay) return new Set<number>();
    return new Set(movablePieces(state, selectedCard));
  }, [selectedCard, canPlay, state]);

  function selectCard(index: 0 | 1) {
    if (state.result || !humanTurn) return;
    if (!canPlay) {
      applyMove(state, { type: "pass", cardIndex: index });
      return;
    }
    setSelectedCard((prev) => {
      const next = prev === index ? null : index;
      if (next !== null) playSfx("card-pick", { volume: 0.85 });
      return next;
    });
    setSelectedPiece(null);
    setNotice(null);
  }

  function selectCell(index: number) {
    if (state.result || !humanTurn || !canPlay) return;
    if (selectedCard === null) {
      setNotice("先に型札を選んでください");
      return;
    }
    if (selectedPiece !== null && pieceTargets.has(index)) {
      applyMove(state, { type: "play", cardIndex: selectedCard, from: selectedPiece, to: index });
      return;
    }
    if (movable.has(index)) {
      setSelectedPiece((prev) => (prev === index ? null : index));
      setNotice(null);
      return;
    }
    if (state.board[index]?.player === state.current) {
      setNotice("この札ではその駒を動かせません");
    }
  }

  if (!started) {
    return (
      <PlaySetupCard
        title="五路の型札"
        description={`${UNOFFICIAL} 5×5の盤で師範と弟子を動かし、型札の通りに進めて相手の師範を取るか門へ入れます。`}
      >
        <PlayModeLocalMatchTabs kind={setupKind} onKindChange={setSetupKind} cpuSupported />
        <PlaySetupSection label="今局の先手">
          <p className="text-sm font-semibold text-fg">先手（下側）から開始</p>
          <p className="text-xs text-fg-subtle">配札後、開始側を下側の先手席に割り当てます</p>
        </PlaySetupSection>
        {setupKind === "cpu" && (
          <>
            <PlaySetupSection label="CPUの強さ">
              <div className="flex justify-center gap-2">
                {([["easy", "弱"], ["normal", "普通"]] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={cpuDifficulty === value}
                    className={setupPillClass(cpuDifficulty === value)}
                    onClick={() => setCpuDifficulty(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </PlaySetupSection>
            <LocalCpuHumanSeatPicker humanSeat={humanSeatPreference} onHumanSeatChange={setHumanSeatPreference} />
          </>
        )}
        <button className="btn-primary btn-lg" type="button" onClick={startGame}>
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  const { current, result } = state;
  const playerLabel = (player: Player) =>
    isCpuMatch ? `${player === humanSeat ? "あなた" : "CPU"}（${LABELS[player]}）` : LABELS[player];

  const action = (() => {
    if (cpuThinking) return "思考中…";
    if (!canPlay) return "動けないため札を交換";
    if (selectedCard === null) return "型札を選択";
    if (selectedPiece === null) return "動かす駒を選択";
    return "移動先を選択";
  })();

  const topPlayer: Player = 1;
  const bottomPlayer: Player = 0;
  const handInteractive = (player: Player) => humanTurn && player === current && !result;
  const swappingHandKey =
    cardSwap != null ? `${cardSwap.player}-${cardSwap.cardIndex}` : null;

  function renderHand(player: Player, side: "top" | "bottom") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        <span className="w-full text-center text-[10px] text-fg-muted sm:w-auto sm:text-xs">
          {playerLabel(player)}の手札
        </span>
        {state.hands[player].map((cardId, index) => {
          const slotKey = `${player}-${index}`;
          const ghost = swappingHandKey === slotKey;
          return (
            <div
              key={`${side}-${slotKey}`}
              ref={(el) => {
                handSlotRefs.current[slotKey] = el;
              }}
              className="inline-flex"
            >
              <FormCardView
                cardId={cardId}
                viewer={player}
                flipped={side === "top"}
                selected={handInteractive(player) && selectedCard === index}
                disabled={!handInteractive(player)}
                dimmed={!handInteractive(player)}
                ghost={ghost}
                onClick={handInteractive(player) ? () => selectCard(index as 0 | 1) : undefined}
              />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-1.5 sm:space-y-3">
      <FiveFormsCardSwapLayer swap={cardSwap} />
      {result ? (
        <ResultPanel
          variant="inline"
          winners={result.winner === null ? [] : [result.winner]}
          winnersLabel={result.winner === null ? undefined : playerLabel(result.winner)}
          draw={result.winner === null}
          details={<p className="text-fg-muted">{REASONS[result.reason]}</p>}
          onReplay={startGame}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={current}
          playerLabel={playerLabel(current)}
          stats={`${state.ply}/${LIMIT}手 · 場「${getFormCard(state.shared).name}」`}
          action={action}
          notice={notice ?? undefined}
        />
      )}

      {renderHand(topPlayer, "top")}

      <div className="flex flex-row items-center gap-1.5 sm:gap-3">
        <div data-board className={boardFrameClass("wood", "min-w-0 flex-1 p-1 sm:p-2.5")}>
          <div className="p-0.5 sm:p-1" role="group" aria-label="盤面">
            <div className="relative mx-auto grid max-w-[min(100%,17.5rem)] grid-cols-5 rounded-sm bg-board-line/80 ring-1 ring-board-ink/70 sm:max-w-[min(100%,22rem)]">
              {state.board.map((piece, index) => {
                const target = pieceTargets.has(index);
                const canSelectPiece = movable.has(index);
                const row = Math.floor(index / SIZE);
                const col = index % SIZE;
                const isSelected = selectedPiece === index;
                const justMoved = lastPlay?.to === index;
                const animating = isFiveFormsFxTarget(fx, index);
                const isLast = justMoved || lastPlay?.from === index;
                const isTemple = index === SENTE_TEMPLE || index === GOTE_TEMPLE;
                const captureTarget = target && piece != null && piece.player !== current;
                const highlight = isSelected
                  ? SELECTED_RING_CLASS
                  : captureTarget
                    ? "ring-2 ring-inset ring-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.55)]"
                    : target
                      ? "ring-2 ring-inset ring-accent/70"
                      : canSelectPiece
                        ? "ring-2 ring-inset ring-sky-300/60"
                        : isLast
                          ? LAST_MOVE_RING_CLASS
                          : "";
                const label = piece
                  ? `${LABELS[piece.player]}の${piece.kind === "master" ? "師範" : "弟子"}`
                  : isTemple
                    ? "門"
                    : "空き";
                return (
                  <button
                    key={index}
                    type="button"
                    disabled={result !== null || !humanTurn}
                    aria-pressed={isSelected}
                    aria-label={`${row + 1}行${col + 1}列、${label}${target ? "、移動先" : ""}${canSelectPiece ? "、動かせる駒" : ""}${captureTarget ? "、取れる" : ""}${isLast ? "、直前の一手" : ""}`}
                    onClick={() => selectCell(index)}
                    className={`relative grid aspect-square min-h-11 min-w-0 place-items-center border-b border-r border-board-line/70 bg-gradient-to-br ${
                      isTemple ? "from-[#f0d5c0] to-board-wood" : "from-board-kaya to-board-kaya-dark"
                    } ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${highlight}`}
                  >
                    {isTemple ? <TempleMark /> : null}
                    {piece ? (
                      <span
                        className={`flex h-full w-full items-center justify-center ${justMoved && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""}`}
                      >
                        <FiveFormsPiece
                          player={piece.player}
                          kind={piece.kind}
                          glow={canSelectPiece && !isSelected}
                        />
                      </span>
                    ) : target ? (
                      <span
                        aria-hidden
                        className="pointer-events-none block size-[26%] rounded-full bg-accent shadow-[0_0_0_2px_rgba(0,0,0,0.35),0_0_8px_rgba(255,92,138,0.55)]"
                      />
                    ) : null}
                    {captureTarget ? (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-[14%] rounded-full border-2 border-rose-400 shadow-[0_0_10px_rgba(251,113,133,0.65)]"
                      />
                    ) : null}
                  </button>
                );
              })}
              <FiveFormsFxLayer fx={fx} finale={finale} />
            </div>
          </div>
        </div>

        <div className="flex w-[4.5rem] shrink-0 flex-col items-center gap-0.5 sm:w-[6.75rem] sm:gap-1">
          <span className="text-[10px] text-fg-muted sm:text-xs">場の札</span>
          <div
            ref={(el) => {
              sharedSlotRef.current = el;
            }}
            className="inline-flex"
          >
            <FormCardView
              cardId={state.shared}
              viewer={current}
              ghost={cardSwap != null}
              label="場の型札"
            />
          </div>
        </div>
      </div>

      {renderHand(bottomPlayer, "bottom")}

      <div className={BOARD_ACTIONS_CLASS}>
        <p className="text-center text-[10px] text-fg-muted sm:text-xs">
          先手：青縁（下）・後手：赤縁（上）・師＝師範・弟＝弟子・鳥居＝門
        </p>
      </div>
    </div>
  );
}

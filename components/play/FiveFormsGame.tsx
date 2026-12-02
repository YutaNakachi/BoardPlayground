"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  PlaySetupSection,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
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
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { FiveFormsOnlineState } from "@/lib/online/moves";
import type { PlayMode } from "@/lib/online/types";
import { playSeatLabel, playWinnersLabel } from "@/lib/local-seat-label";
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
  opponentOf,
  type DealResult,
  type FiveFormsState,
  type Move,
  type Player,
} from "@/lib/play/five-forms";

const LABELS = ["先手", "後手"] as const;
const UNOFFICIAL =
  "市販のボードゲームを参考にした、ボドパッ！独自の非公式プレイ版です。公式商品・権利者とは関係ありません。";
const SETUP_DESCRIPTION = `${UNOFFICIAL} 5×5の盤で師範と弟子を動かし、型札の通りに進めて相手の師範を取るか門へ入れます。`;
const REASONS = {
  capture: "相手の師範を取りました。",
  temple: "自分の師範を相手陣の門へ入れました。",
  limit: "200手に達したため引き分けです。",
} as const;

type LocalPhase = "setup" | "playing" | "game-over";
type LastPlay = { from: number; to: number } | null;

function toCore(state: FiveFormsOnlineState): FiveFormsState {
  const { phase: _phase, ...core } = state;
  return core;
}

export function FiveFormsGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("five-forms");

  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [dealPreview, setDealPreview] = useState<DealResult>(() => dealFiveForms());
  const [{ state, lastPlay }, setPosition] = useState(() => ({
    state: initialFiveForms(dealPreview),
    lastPlay: null as LastPlay,
  }));
  const [selectedCard, setSelectedCard] = useState<0 | 1 | null>(null);
  const [selectedPiece, setSelectedPiece] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [onlineLastPlay, setOnlineLastPlay] = useState<LastPlay>(null);

  const handSlotRefs = useRef<Partial<Record<string, HTMLElement | null>>>({});
  const sharedSlotRef = useRef<HTMLElement | null>(null);
  const prevOnlineBoardRef = useRef<FiveFormsOnlineState["board"] | null>(null);

  const isOnlinePlay =
    online.phase === "playing" || online.phase === "finished";

  const {
    matchKind,
    cpuDifficulty,
    setCpuDifficulty,
    cpuThinking,
    humanSeat,
    humanSeatPreference,
    setHumanSeatPreference,
    humanTurn,
    prepareLocalStart,
  } = useLocalCpuMatch({
    mode,
    setPlayMode,
    isOnline: isOnlinePlay,
    localActive: localPhase === "playing" || localPhase === "game-over",
    gameOver: localPhase === "game-over",
    turnPlayer: state.current,
  });

  useEffect(() => {
    if (
      online.room?.code &&
      (online.phase === "waiting" ||
        online.phase === "playing" ||
        online.phase === "finished")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    }
  }, [online.room?.code, online.phase, setPlayMode]);

  const stateRef = useStateRef(state);
  const applyLocalMove = useCallback((snapshot: FiveFormsState, move: Move) => {
    setPosition((position) => {
      if (position.state !== snapshot) return position;
      const next = applyFiveFormsMove(snapshot, move);
      if (next === snapshot) return position;
      const last: LastPlay =
        move.type === "play" ? { from: move.from, to: move.to } : null;
      return { state: next, lastPlay: last };
    });
    setSelectedCard(null);
    setSelectedPiece(null);
    setNotice(null);
  }, []);

  useEffect(() => {
    if (!isOnlinePlay && state.result) setLocalPhase("game-over");
  }, [isOnlinePlay, state.result]);

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef,
    chooseMove,
    applyMove: applyLocalMove,
  });

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      prepareLocalStart(kind);
      const deal = dealPreview;
      setPosition({ state: initialFiveForms(deal), lastPlay: null });
      setSelectedCard(null);
      setSelectedPiece(null);
      setNotice(null);
      setLocalPhase("playing");
      setDealPreview(dealFiveForms());
    },
    [dealPreview, prepareLocalStart, recordLocalPlay]
  );

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as FiveFormsOnlineState | null;
  const activeCore: FiveFormsState | null = isOnline
    ? onlineState
      ? toCore(onlineState)
      : null
    : localPhase === "setup"
      ? null
      : state;

  useEffect(() => {
    if (!isOnline || !onlineState) {
      prevOnlineBoardRef.current = null;
      return;
    }
    const prev = prevOnlineBoardRef.current;
    const next = onlineState.board;
    if (prev && onlineState.ply > 0) {
      let from: number | null = null;
      let to: number | null = null;
      for (let i = 0; i < next.length; i++) {
        const before = prev[i];
        const after = next[i];
        const beforeKey = before ? `${before.player}-${before.kind}` : null;
        const afterKey = after ? `${after.player}-${after.kind}` : null;
        if (beforeKey === afterKey) continue;
        if (before && !after) from = i;
        if (after && (!before || beforeKey !== afterKey)) to = i;
      }
      setOnlineLastPlay(from != null && to != null ? { from, to } : null);
    } else if (onlineState.ply === 0) {
      setOnlineLastPlay(null);
    }
    prevOnlineBoardRef.current = next;
    setSelectedCard(null);
    setSelectedPiece(null);
    setNotice(null);
  }, [isOnline, onlineState]);

  const slotApi = useMemo(
    () => ({
      hand: (player: Player, index: 0 | 1) =>
        handSlotRefs.current[`${player}-${index}`] ?? null,
      shared: () => sharedSlotRef.current,
    }),
    []
  );

  const boardForFx = activeCore?.board ?? state.board;
  const handsForFx = activeCore?.hands ?? state.hands;
  const sharedForFx = activeCore?.shared ?? state.shared;
  const resultForFx = activeCore?.result ?? null;

  const { fx, finale, cardSwap } = useFiveFormsFx(
    boardForFx,
    handsForFx,
    sharedForFx,
    resultForFx,
    slotApi
  );

  const sfxCells = useMemo(
    () => boardForFx.map((cell) => (cell ? `${cell.player}-${cell.kind}` : null)),
    [boardForFx]
  );
  usePieceMoveSfx(sfxCells, {
    place: "wood-place",
    capture: "capture",
    slide: "slide",
    landDelayMs: fx?.slideMs ?? 0,
    captureStepMs: 120,
  });
  useSfxOnChange(resultForFx?.reason ?? null, (reason) => {
    if (reason === "limit") {
      playSfx("finish");
      return;
    }
    if (reason !== "capture" && reason !== "temple") return;
    const outcome = resolveOutcomeSfx({
      winners: resultForFx?.winner == null ? [] : [resultForFx.winner],
      draw: resultForFx?.winner == null,
      perspectiveSeat: isOnline
        ? online.mySeat
        : matchKind === "cpu"
          ? humanSeat
          : null,
    });
    playSfx(outcome, { delayMs: (fx?.slideMs ?? 0) + 80 });
  });

  const canAct = isOnline ? online.isMyTurn : humanTurn && !cpuThinking;

  const canPlay = activeCore ? hasAnyPlayMove(activeCore) : false;
  const pieceTargets = useMemo(() => {
    if (!activeCore || selectedCard === null || selectedPiece === null) {
      return new Set<number>();
    }
    return new Set(destinationsFor(activeCore, selectedCard, selectedPiece));
  }, [selectedCard, selectedPiece, activeCore]);
  const movable = useMemo(() => {
    if (!activeCore || selectedCard === null || !canPlay) return new Set<number>();
    return new Set(movablePieces(activeCore, selectedCard));
  }, [selectedCard, canPlay, activeCore]);

  function selectCard(index: 0 | 1) {
    if (!activeCore || activeCore.result || !canAct) return;
    if (!canPlay) {
      const move: Move = { type: "pass", cardIndex: index };
      if (isOnline) {
        void online.handleMove({ type: "five-forms", move });
        setSelectedCard(null);
        setSelectedPiece(null);
        return;
      }
      applyLocalMove(activeCore, move);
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
    if (!activeCore || activeCore.result || !canAct || !canPlay) return;
    if (selectedCard === null) {
      setNotice("先に型札を選んでください");
      return;
    }
    if (selectedPiece !== null && pieceTargets.has(index)) {
      const move: Move = {
        type: "play",
        cardIndex: selectedCard,
        from: selectedPiece,
        to: index,
      };
      if (isOnline) {
        void online.handleMove({ type: "five-forms", move });
        setSelectedCard(null);
        setSelectedPiece(null);
        setNotice(null);
        return;
      }
      applyLocalMove(activeCore, move);
      return;
    }
    if (movable.has(index)) {
      setSelectedPiece((prev) => (prev === index ? null : index));
      setNotice(null);
      return;
    }
    if (activeCore.board[index]?.player === activeCore.current) {
      setNotice("この札ではその駒を動かせません");
    }
  }

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelectedCard(null);
    setSelectedPiece(null);
    setNotice(null);
    setDealPreview(dealFiveForms());
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") ||
    online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart()}
        extra={
          <PlaySetupSection label="先手">
            <p className="text-center text-sm font-medium text-white">
              配札後、開始側を下側の先手に割り当てます
            </p>
          </PlaySetupSection>
        }
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="五路の型札"
        description={SETUP_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
        extra={
          mode === "local"
            ? (kind) =>
                kind === "pvp" ? (
                  <PlaySetupSection label="今局の先手">
                    <p className="text-sm font-semibold text-fg">
                      先手（下側）から開始
                    </p>
                    <p className="text-xs text-fg-subtle">
                      配札後、開始側を下側の先手席に割り当てます
                    </p>
                  </PlaySetupSection>
                ) : (
                  <>
                    <PlaySetupSection label="CPUの強さ">
                      <div className="flex justify-center gap-2">
                        {(
                          [
                            ["easy", "弱"],
                            ["normal", "普通"],
                          ] as const
                        ).map(([value, label]) => (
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
                    <LocalCpuHumanSeatPicker
                      humanSeat={humanSeatPreference}
                      onHumanSeatChange={setHumanSeatPreference}
                    />
                  </>
                )
            : undefined
        }
      />
    );
  }

  if (!activeCore) return null;

  const { current, result } = activeCore;
  const roomPlayers = isOnline ? online.players : [];
  // オンラインでは自分を手前（下側）に。観戦・ローカルは先手を下側のまま
  const bottomPlayer: Player =
    isOnline && online.mySeat === 1 ? 1 : 0;
  const topPlayer = opponentOf(bottomPlayer);
  const boardFlipped = bottomPlayer === 1;
  const activeLastPlay = isOnline ? onlineLastPlay : lastPlay;

  const action = (() => {
    if (cpuThinking) return "思考中…";
    if (isOnline && !online.isMyTurn) return "相手の手番です";
    if (!canPlay) return "動けないため札を交換";
    if (selectedCard === null) return "型札を選択";
    if (selectedPiece === null) return "動かす駒を選択";
    return "移動先を選択";
  })();

  const handInteractive = (player: Player) =>
    canAct && player === current && !result;
  const swappingHandKey =
    cardSwap != null ? `${cardSwap.player}-${cardSwap.cardIndex}` : null;

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch(),
    reset
  );

  function renderHand(player: Player, side: "top" | "bottom") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
        <span className="w-full text-center text-[10px] text-fg-muted sm:w-auto sm:text-xs">
          {localCpuTurnLabel(
            matchKind,
            player,
            humanSeat,
            playSeatLabel(isOnline, roomPlayers, player)
          )}
          の手札
        </span>
        {activeCore!.hands[player].map((cardId, index) => {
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
                onClick={
                  handInteractive(player)
                    ? () => selectCard(index as 0 | 1)
                    : undefined
                }
              />
            </div>
          );
        })}
      </div>
    );
  }

  const isGameOver = result !== null;
  const winners =
    result == null
      ? null
      : result.winner === null
        ? []
        : [result.winner];

  return (
    <div className="mx-auto w-full max-w-xl space-y-1.5 sm:space-y-3">
      <FiveFormsCardSwapLayer swap={cardSwap} />
      {isGameOver && winners !== null ? (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          sfx={false}
          variant="inline"
          winners={winners}
          draw={result!.winner === null}
          winnersLabel={
            result!.winner === null
              ? undefined
              : playWinnersLabel(isOnline, roomPlayers, winners)
          }
          {...replayProps}
          details={<p className="text-fg-muted">{REASONS[result!.reason]}</p>}
        />
      ) : (
        <TurnBanner
          compact
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={current}
          playerLabel={localCpuTurnLabel(
            matchKind,
            current,
            humanSeat,
            playSeatLabel(isOnline, roomPlayers, current)
          )}
          stats={`${activeCore.ply}/${LIMIT}手 · 場「${getFormCard(activeCore.shared).name}」`}
          action={action}
          notice={notice ?? undefined}
        />
      )}

      {renderHand(topPlayer, "top")}

      <div className="flex flex-row items-center gap-1.5 sm:gap-3">
        <div data-board className={boardFrameClass("wood", "min-w-0 flex-1 p-1 sm:p-2.5")}>
          <div className="p-0.5 sm:p-1" role="group" aria-label="盤面">
            <div
              className={`relative mx-auto grid max-w-[min(100%,17.5rem)] grid-cols-5 rounded-sm bg-board-line/80 ring-1 ring-board-ink/70 sm:max-w-[min(100%,22rem)] ${
                boardFlipped ? "rotate-180" : ""
              }`}
            >
              {activeCore.board.map((piece, index) => {
                const target = pieceTargets.has(index);
                const canSelectPiece = movable.has(index);
                const row = Math.floor(index / SIZE);
                const col = index % SIZE;
                const isSelected = selectedPiece === index;
                const justMoved = activeLastPlay?.to === index;
                const animating = isFiveFormsFxTarget(fx, index);
                const isLast =
                  justMoved || activeLastPlay?.from === index;
                const isTemple =
                  index === SENTE_TEMPLE || index === GOTE_TEMPLE;
                const captureTarget =
                  target && piece != null && piece.player !== current;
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
                    disabled={result !== null || !canAct}
                    aria-pressed={isSelected}
                    aria-label={`${row + 1}行${col + 1}列、${label}${target ? "、移動先" : ""}${canSelectPiece ? "、動かせる駒" : ""}${captureTarget ? "、取れる" : ""}${isLast ? "、直前の一手" : ""}`}
                    onClick={() => selectCell(index)}
                    className={`relative grid aspect-square min-h-11 min-w-0 place-items-center border-b border-r border-board-line/70 bg-gradient-to-br ${
                      isTemple
                        ? "from-[#f0d5c0] to-board-wood"
                        : "from-board-kaya to-board-kaya-dark"
                    } ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${highlight}`}
                  >
                    <span
                      className={`contents ${boardFlipped ? "[&>*]:rotate-180" : ""}`}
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
                    </span>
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
              cardId={activeCore.shared}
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
          先手：青縁（開始側）・後手：赤縁・師＝師範・弟＝弟子・鳥居＝門
          {boardFlipped ? " · 自分側を手前に表示" : ""}
        </p>
      </div>
    </div>
  );
}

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
import {
  roleForFiveFormsSeat,
  seatForFiveFormsRole,
} from "@/lib/online/move-adapters/five-forms";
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
  "市販のボードゲームを参考にした、ボドパッ！独自の非公式版です。権利者が提供する公式版ではありません。";
const SETUP_DESCRIPTION = `${UNOFFICIAL} 5×5の盤で、型札のとおりに師範と弟子を動かします。相手の師範を取るか、自分の師範が相手の門に入れば勝ちです。`;
const REASONS = {
  capture: "師範の捕獲で決着しました。",
  temple: "師範が敵陣の門に到達しました。",
  limit: "200手に達したため引き分けです。",
} as const;

type LocalPhase = "setup" | "playing" | "game-over";
type LastPlay = { from: number; to: number } | null;

function toCore(state: FiveFormsOnlineState): FiveFormsState {
  const { phase: _phase, starterSeat: _seat, ...core } = state;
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
  const handSlotRefs = useRef<Partial<Record<string, HTMLElement | null>>>({});
  const sharedSlotRef = useRef<HTMLElement | null>(null);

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
      if (next.result) setLocalPhase("game-over");
      const last: LastPlay =
        move.type === "play" ? { from: move.from, to: move.to } : null;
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
  const starterSeat =
    isOnline && onlineState && (onlineState.starterSeat === 0 || onlineState.starterSeat === 1)
      ? onlineState.starterSeat
      : 0;
  // オンラインでは自分の役割側を手前に。観戦・ローカルは先手を下側のまま
  const bottomPlayer: Player =
    isOnline && online.mySeat >= 0
      ? roleForFiveFormsSeat(online.mySeat, starterSeat)
      : 0;
  const boardFlipped = bottomPlayer === 1;
  const winner = resultForFx?.winner;
  const winnerSeats = winner == null
    ? []
    : [isOnline ? seatForFiveFormsRole(winner, starterSeat) : winner];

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
      winners: winnerSeats,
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
              先手は開始時にランダムで決まります。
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
                  <PlaySetupSection label="今回の先手">
                    <p className="text-sm font-semibold text-fg">
                      先手（下側）から開始
                    </p>
                    <p className="text-xs text-fg-subtle">
                      配札で先手を決めます。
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
  const winnersLabel = winnerSeats.length ? playWinnersLabel(isOnline, roomPlayers, winnerSeats) : undefined;
  const resultDetail = result && winnersLabel && result.reason !== "limit"
    ? result.reason === "capture"
      ? `${winnersLabel}が師範を取りました。`
      : `${winnersLabel}の師範が敵陣の門に到達しました。`
    : result && REASONS[result.reason];
  const topPlayer = opponentOf(bottomPlayer);
  const turnSeat = isOnline
    ? seatForFiveFormsRole(current, starterSeat)
    : current;
  const activeLastPlay = lastPlay;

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
            isOnline ? seatForFiveFormsRole(player, starterSeat) : player,
            humanSeat,
            playSeatLabel(
              isOnline,
              roomPlayers,
              isOnline ? seatForFiveFormsRole(player, starterSeat) : player
            )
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
                player={player}
                boardFlipped={boardFlipped}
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

  return (
    <div className="mx-auto w-full max-w-xl space-y-1.5 sm:space-y-3">
      <FiveFormsCardSwapLayer swap={cardSwap} boardFlipped={boardFlipped} />
      {result ? (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          sfx={false}
          variant="inline"
          winners={winnerSeats}
          winnerColorIndex={isOnline && result.winner !== null ? 1 - result.winner : undefined}
          draw={result.winner === null}
          winnersLabel={winnersLabel}
          {...replayProps}
          details={<p className="text-fg-muted">{resultDetail}</p>}
        />
      ) : (
        <TurnBanner
          compact
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={isOnline ? 1 - current : turnSeat}
          playerLabel={localCpuTurnLabel(
            matchKind,
            turnSeat,
            humanSeat,
            playSeatLabel(isOnline, roomPlayers, turnSeat)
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
                    <span className="contents">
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
              player={current}
              boardFlipped={boardFlipped}
              ghost={cardSwap != null}
              label="場の型札"
            />
          </div>
        </div>
      </div>

      {renderHand(bottomPlayer, "bottom")}

      <div className={BOARD_ACTIONS_CLASS}>
        <p className="text-center text-[10px] text-fg-muted sm:text-xs">
          先手：青縁（開始側）・後手：ピンク縁・師＝師範・弟＝弟子・鳥居＝門
          {boardFlipped ? " · 自分側を手前に表示" : ""}
        </p>
      </div>
    </div>
  );
}

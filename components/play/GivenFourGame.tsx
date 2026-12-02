"use client";

import { useCallback, useEffect, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { LocalCpuHumanSeatPicker } from "@/components/play/shared/LocalCpuHumanSeatPicker";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import {
  PlaySetupSection,
  PlaySetupStack,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  boardFrameClass,
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  LEGAL_CELL_RING_CLASS,
  PLAY_STACK_CLASS,
} from "@/components/play/shared/board-ui";
import {
  GIVEN_FOUR_FX_CSS,
  GivenFourWinGlow,
  placeDropClass,
} from "@/components/play/given-four/GivenFourFx";
import {
  PieceGlyph,
  shortTraitChips,
} from "@/components/play/given-four/PieceGlyph";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { useOnlineSquareWins } from "@/hooks/useOnlineSquareWins";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { playSfx, useSfxOnChange } from "@/hooks/useSfx";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { GivenFourOnlineState } from "@/lib/online/moves";
import type { PlayMode } from "@/lib/online/types";
import { playSeatLabel, playWinnersLabel } from "@/lib/local-seat-label";
import { chooseMove } from "@/lib/play/given-four/ai";
import {
  applyGivenFourMove,
  givenFourMoves,
  initialGivenFour,
  SIZE,
  type GivenFourMove,
  type GivenFourState,
  type Player,
} from "@/lib/play/given-four";
import {
  pieceAriaLabel,
  sharedTraitLabels,
} from "@/lib/play/given-four/labels";

const UNOFFICIAL =
  "市販のボードゲームを参考にした、ボドパッ！独自の非公式プレイ版です。公式商品・権利者とは関係ありません。";

const SETUP_DESCRIPTION = `${UNOFFICIAL} 相手から渡された駒を4×4に置き、性質が揃う4並びを作った方が勝ちです。`;

type LocalPhase = "setup" | "playing" | "game-over";

function SquareWinsPicker({
  value,
  onChange,
  readOnly = false,
}: {
  value: boolean;
  onChange?: (next: boolean) => void;
  readOnly?: boolean;
}) {
  return (
    <PlaySetupSection
      label="上級ルール"
      hint="オンにすると、隣り合う2×2の正方形4マスも勝ちになります。"
    >
      {readOnly ? (
        <p className="text-center text-sm font-medium text-white">
          {value ? "2×2も勝ち" : "オフ"}
        </p>
      ) : (
        <div className="flex justify-center gap-2">
          <button
            type="button"
            aria-pressed={!value}
            className={setupPillClass(!value)}
            onClick={() => onChange?.(false)}
          >
            オフ
          </button>
          <button
            type="button"
            aria-pressed={value}
            className={setupPillClass(value)}
            onClick={() => onChange?.(true)}
          >
            2×2も勝ち
          </button>
        </div>
      )}
    </PlaySetupSection>
  );
}

function onlineToCore(state: GivenFourOnlineState): GivenFourState {
  return {
    board: state.board,
    pool: state.pool,
    holding: state.holding,
    phase: state.step,
    current: state.current,
    squareWins: state.squareWins,
    result: state.result,
    ply: state.ply,
  };
}

export function GivenFourGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("given-four");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const { squareWins: onlineSquareWins, onSquareWinsChange } =
    useOnlineSquareWins(online);

  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [squareWins, setSquareWins] = useState(false);
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [state, setState] = useState<GivenFourState>(() => initialGivenFour());
  const [lastPlaced, setLastPlaced] = useState<number | null>(null);
  const [hoverPiece, setHoverPiece] = useState<number | null>(null);
  const [focusPiece, setFocusPiece] = useState<number | null>(null);
  const [pendingGive, setPendingGive] = useState<number | null>(null);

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

  const stateRef = useStateRef(state);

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

  const applyLocalMove = useCallback(
    (snapshot: GivenFourState, move: GivenFourMove) => {
      const next = applyGivenFourMove(snapshot, move);
      if (next === snapshot) return;
      if (move.type === "place") setLastPlaced(move.index);
      if (move.type === "give") setPendingGive(null);
      setState((current) => (current === snapshot ? next : current));
      if (next.result) setLocalPhase("game-over");
    },
    []
  );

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
      setState(
        initialGivenFour({
          squareWins,
          firstPlayer:
            kind === "pvp"
              ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
              : 0,
        })
      );
      setLastPlaced(null);
      setHoverPiece(null);
      setFocusPiece(null);
      setPendingGive(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, prepareLocalStart, recordLocalPlay, squareWins]
  );

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as GivenFourOnlineState | null;
  const activeCore: GivenFourState | null = isOnline
    ? onlineState
      ? onlineToCore(onlineState)
      : null
    : localPhase === "setup"
      ? null
      : state;

  useSfxOnChange(activeCore?.ply ?? 0, (ply, prev) => {
    if (typeof prev === "number" && ply > prev) playSfx("wood-place");
  });
  useSfxOnChange(activeCore?.holding ?? null, (holding, prev) => {
    if (holding !== null && prev === null) playSfx("card-pick");
  });

  useEffect(() => {
    if (!isOnline || !onlineState) return;
    if (onlineState.ply > 0) {
      const board = onlineState.board;
      for (let i = board.length - 1; i >= 0; i--) {
        if (board[i] !== null) {
          setLastPlaced(i);
          break;
        }
      }
    }
  }, [isOnline, onlineState?.ply, onlineState?.board]);

  const canAct = isOnline
    ? online.isMyTurn
    : humanTurn && !cpuThinking;

  function onCell(index: number) {
    if (!activeCore || activeCore.result || activeCore.phase !== "place") return;
    if (!canAct) return;
    if (isOnline) {
      void online.handleMove({ type: "place", index });
      return;
    }
    applyLocalMove(activeCore, { type: "place", index });
  }

  function onPoolPiece(piece: number) {
    if (
      !activeCore ||
      activeCore.result ||
      activeCore.phase !== "give" ||
      pendingGive !== null ||
      !canAct
    ) {
      return;
    }
    playSfx("select");
    setPendingGive(piece);
    const snapshot = activeCore;
    window.setTimeout(() => {
      setPendingGive(null);
      if (isOnline) {
        void online.handleMove({ type: "give", piece });
        return;
      }
      applyLocalMove(snapshot, { type: "give", piece });
    }, 160);
  }

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setLastPlaced(null);
    setHoverPiece(null);
    setFocusPiece(null);
    setPendingGive(null);
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") ||
    online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  const startParams = {
    firstPlayer,
    gameOptions: { squareWins: onlineSquareWins },
  };

  const hostLobbyExtra = (
    <PlaySetupStack>
      <SquareWinsPicker
        value={onlineSquareWins}
        onChange={online.isHost ? onSquareWinsChange : undefined}
        readOnly={!online.isHost}
      />
      <OnlineFirstPlayerPicker
        players={online.players}
        value={firstPlayer}
        onChange={online.isHost ? onFirstPlayerChange : undefined}
        readOnly={!online.isHost}
      />
    </PlaySetupStack>
  );

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart(startParams)}
        extra={hostLobbyExtra}
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="シェア四目"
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
            ? (kind) => (
                <PlaySetupStack>
                  <SquareWinsPicker value={squareWins} onChange={setSquareWins} />
                  {kind === "pvp" ? (
                    <LocalFirstPlayerPicker
                      value={localFirstChoice}
                      onChange={setLocalFirstChoice}
                    />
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
                  )}
                </PlaySetupStack>
              )
            : undefined
        }
      />
    );
  }

  if (!activeCore) return null;

  const { current, result, phase, holding, pool } = activeCore;
  const roomPlayers = isOnline ? online.players : [];
  const winLine = result?.kind === "win" ? result.line : null;
  const winShared =
    result?.kind === "win" && winLine
      ? sharedTraitLabels(activeCore.board[winLine.cells[0]!]!, winLine.shared)
      : [];

  const action = cpuThinking
    ? "思考中…"
    : isOnline && !online.isMyTurn
      ? "相手の手番です"
      : phase === "place"
        ? "置く場所を選んでください"
        : "相手に渡す駒を選んでください";

  const placeTargets = new Set(
    phase === "place"
      ? givenFourMoves(activeCore).map((m) =>
          m.type === "place" ? m.index : -1
        )
      : []
  );

  const inspected =
    hoverPiece ??
    focusPiece ??
    pendingGive ??
    (phase === "place" ? holding : null);
  const traitHint =
    inspected !== null ? shortTraitChips(inspected).join("・") : "\u00a0";

  const isGameOver = Boolean(result);
  const winners =
    result?.kind === "win" ? [result.winner] : result?.kind === "draw" ? [] : null;
  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch(startParams),
    reset
  );

  return (
    <div className={`${PLAY_STACK_CLASS} mx-auto max-w-lg`}>
      <style>{GIVEN_FOUR_FX_CSS}</style>
      {isGameOver && winners !== null ? (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          draw={result?.kind === "draw"}
          winnersLabel={
            result?.kind === "win"
              ? playWinnersLabel(isOnline, roomPlayers, winners)
              : undefined
          }
          {...replayProps}
          replayExtra={
            isOnline && online.isHost ? (
              <PlaySetupStack>
                <SquareWinsPicker
                  value={onlineSquareWins}
                  onChange={onSquareWinsChange}
                />
                <OnlineFirstPlayerPicker
                  players={online.players}
                  value={firstPlayer}
                  onChange={onFirstPlayerChange}
                />
              </PlaySetupStack>
            ) : undefined
          }
          details={
            result?.kind === "win" ? (
              <p className="text-fg-muted">
                揃った性質：
                <span className="font-semibold text-accent">
                  {winShared.join("・")}
                </span>
              </p>
            ) : (
              <p className="text-fg-muted">
                盤が埋まりましたが、性質共有の4並びはありません。
              </p>
            )
          }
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
          stats={activeCore.squareWins ? "上級：2×2あり" : undefined}
          action={action}
        />
      )}

      <div className="flex flex-col items-center gap-1">
        <p className="text-[11px] tracking-wide text-fg-muted">いま置く駒</p>
        <div
          className="relative flex h-[5.25rem] w-[5.25rem] items-center justify-center sm:h-24 sm:w-24"
          aria-live="polite"
        >
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-gradient-to-br from-board-wood-light via-board-wood to-board-wood-dark shadow-[inset_0_3px_10px_rgba(0,0,0,0.45),0_6px_14px_-6px_rgba(0,0,0,0.55)] ring-1 ring-board-ink/50"
          />
          <span
            aria-hidden
            className="absolute inset-[18%] rounded-full bg-board-ink/55 shadow-[inset_0_4px_10px_rgba(0,0,0,0.65)]"
          />
          {holding !== null ? (
            <PieceGlyph
              key={holding}
              piece={holding}
              size="lg"
              className="gf-hold-arrive relative z-[1]"
            />
          ) : result ? null : (
            <span className="relative z-[1] max-w-[4.5rem] text-center text-[10px] leading-snug text-fg-subtle/80">
              相手が駒を選んでいます
            </span>
          )}
        </div>
      </div>

      <div
        data-board
        className={boardFrameClass(
          "wood",
          "relative w-full max-w-[min(100%,20rem)] p-2.5 sm:max-w-sm sm:p-3"
        )}
      >
        <div
          className="relative aspect-square w-full rounded-md bg-gradient-to-br from-board-kaya via-board-kaya-dark to-board-wood p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),inset_0_-2px_8px_rgba(0,0,0,0.25)] ring-1 ring-board-ink/40"
          role="grid"
          aria-label="4×4の盤"
        >
          <div className="relative h-full w-full">
            <div
              className="grid h-full w-full gap-1.5"
              style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }}
            >
              {activeCore.board.map((piece, index) => {
                const row = Math.floor(index / SIZE);
                const col = index % SIZE;
                const canPlace = placeTargets.has(index) && canAct && !result;
                const highlighted = winLine?.cells.includes(index) ?? false;
                const justPlaced = lastPlaced === index;
                return (
                  <button
                    key={index}
                    type="button"
                    role="gridcell"
                    disabled={!!result || !canPlace}
                    aria-label={`${row + 1}行${col + 1}列${
                      piece !== null ? `、${pieceAriaLabel(piece)}` : "、空き"
                    }${canPlace ? "、置けます" : ""}`}
                    onClick={() => onCell(index)}
                    className={[
                      "relative flex aspect-square min-h-[44px] min-w-[44px] items-center justify-center rounded-full",
                      "bg-board-ink/55 shadow-[inset_0_5px_12px_rgba(0,0,0,0.55),inset_0_-1px_0_rgba(255,255,255,0.08)]",
                      "ring-1 ring-board-ink/40",
                      CELL_FOCUS_CLASS,
                      canPlace
                        ? `${CELL_HOVER_CLASS} ${LEGAL_CELL_RING_CLASS} cursor-pointer`
                        : "",
                      justPlaced && !highlighted
                        ? "ring-2 ring-inset ring-amber-200/80"
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {piece !== null && (
                      <PieceGlyph
                        piece={piece}
                        size="md"
                        decorative
                        highlight={highlighted}
                        className={placeDropClass(justPlaced)}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <GivenFourWinGlow line={winLine} size={SIZE} />
          </div>
        </div>
      </div>

      <div
        className="flex min-h-9 items-center justify-center px-2 text-center"
        aria-live="polite"
      >
        {winShared.length > 0 ? (
          <p className="font-display text-lg font-semibold tracking-wide text-accent sm:text-xl">
            {winShared.join("・")}
          </p>
        ) : (
          <span className="text-sm text-transparent">-</span>
        )}
      </div>

      <div className="flex w-full flex-col gap-1.5">
        <p className="text-center text-[11px] text-fg-muted">
          渡す前の駒置き場（残り{pool.length}）
        </p>
        <div
          className="rounded-2xl bg-gradient-to-br from-board-wood-light via-board-wood to-board-wood-dark p-2 shadow-[inset_0_2px_0_rgba(255,255,255,0.12),0_10px_24px_-12px_rgba(0,0,0,0.65)] ring-1 ring-board-ink/50"
          role="list"
          aria-label="残りの駒"
        >
          <div className="grid grid-cols-8 gap-1 rounded-xl bg-board-ink/35 p-1.5 shadow-[inset_0_4px_12px_rgba(0,0,0,0.45)] sm:grid-cols-8 sm:gap-1.5 sm:p-2">
            {pool.map((piece) => {
              const canGive = phase === "give" && canAct && !result;
              const lifting = pendingGive === piece;
              return (
                <button
                  key={piece}
                  type="button"
                  role="listitem"
                  disabled={!canGive}
                  aria-label={`${pieceAriaLabel(piece)}${canGive ? "、渡す" : ""}`}
                  onClick={() => onPoolPiece(piece)}
                  onMouseEnter={() => setHoverPiece(piece)}
                  onMouseLeave={() =>
                    setHoverPiece((cur) => (cur === piece ? null : cur))
                  }
                  onFocus={() => setFocusPiece(piece)}
                  onBlur={() =>
                    setFocusPiece((cur) => (cur === piece ? null : cur))
                  }
                  className={[
                    "flex min-h-11 min-w-0 items-center justify-center rounded-lg p-0.5",
                    CELL_FOCUS_CLASS,
                    canGive
                      ? `${CELL_HOVER_CLASS} cursor-pointer hover:bg-board-kaya/20`
                      : "opacity-90",
                    lifting ? "bg-board-kaya/25" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <PieceGlyph
                    piece={piece}
                    size="sm"
                    decorative
                    lifted={lifting}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="flex min-h-7 items-center justify-center text-center text-xs text-fg-muted"
          aria-live="polite"
        >
          {traitHint}
        </div>
      </div>
    </div>
  );
}

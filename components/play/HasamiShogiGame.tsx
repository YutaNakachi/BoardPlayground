"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  boardFrameClass,
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  LAST_MOVE_RING_CLASS,
  LEGAL_CELL_RING_CLASS,
  LEGAL_DOT_CLASS,
  PIECE_IN_CLASS,
  SELECTED_RING_CLASS,
} from "@/components/play/shared/board-ui";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import {
  HasamiShogiFxLayer,
  isHasamiFxTarget,
  useHasamiShogiFx,
} from "@/components/play/hasami-shogi/HasamiShogiFx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { HasamiShogiOnlineState } from "@/lib/online/moves";
import { playSeatLabel, playWinnersLabel } from "@/lib/local-seat-label";
import type { PlayMode } from "@/lib/online/types";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { chooseMove } from "@/lib/play/hasami-shogi/ai";
import {
  LIMIT,
  SIZE,
  applyHasamiShogiMove,
  hasamiShogiMoves,
  initialHasamiShogi,
  type HasamiShogiState,
  type Move,
  type Player,
} from "@/lib/play/hasami-shogi";
import { usePieceMoveSfx } from "@/hooks/useSfx";

const PIECE_SHAPE = "[clip-path:polygon(50%_0,84%_14%,100%_100%,0_100%,16%_14%)]";

const LABELS = ["先手", "後手"] as const;
const REASONS = {
  "capture-lead": "取った駒の差が5枚以上になりました。",
  blocked: "次の手番で動かせる駒がありません。",
  limit: "300手に達した時点の、取った駒の枚数で決着しました。",
};

type LocalPhase = "setup" | "playing" | "game-over";

function toCore(state: HasamiShogiOnlineState): HasamiShogiState {
  const { phase: _phase, ...core } = state;
  return core;
}

export function HasamiShogiGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("hasami-shogi");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);

  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [{ state, lastMove }, setPosition] = useState(() => ({
    state: initialHasamiShogi(),
    lastMove: null as Move | null,
  }));
  const [selected, setSelected] = useState<number | null>(null);
  const [onlineLastMove, setOnlineLastMove] = useState<Move | null>(null);
  const prevOnlineBoardRef = useRef<HasamiShogiState["board"] | null>(null);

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

  useEffect(() => {
    if (!isOnlinePlay && state.result) setLocalPhase("game-over");
  }, [isOnlinePlay, state.result]);

  const stateRef = useStateRef(state);
  const applyLocalMove = useCallback(
    (snapshot: HasamiShogiState, move: Move) => {
      setPosition((position) => {
        if (position.state !== snapshot) return position;
        const next = applyHasamiShogiMove(snapshot, move);
        return next === snapshot
          ? position
          : { state: next, lastMove: move };
      });
      setSelected(null);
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
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setPosition({
        state: { ...initialHasamiShogi(), current: starter },
        lastMove: null,
      });
      setSelected(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, prepareLocalStart, recordLocalPlay]
  );

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as HasamiShogiOnlineState | null;
  const activeCore: HasamiShogiState | null = isOnline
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
        if (prev[i] === next[i]) continue;
        if (prev[i] !== null && next[i] === null) from = i;
        if (next[i] !== null && prev[i] !== next[i]) to = i;
      }
      setOnlineLastMove(
        from != null && to != null ? { from, to } : null
      );
    } else if (onlineState.ply === 0) {
      setOnlineLastMove(null);
    }
    prevOnlineBoardRef.current = next;
    setSelected(null);
  }, [isOnline, onlineState]);

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelected(null);
    setPosition({ state: initialHasamiShogi(), lastMove: null });
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") ||
    online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  const canAct = isOnline ? online.isMyTurn : humanTurn && !cpuThinking;

  const targets = new Set(
    activeCore && selected !== null
      ? hasamiShogiMoves(activeCore, selected).map(({ to }) => to)
      : []
  );

  function selectCell(index: number) {
    if (!activeCore || activeCore.result || !canAct) return;
    if (selected !== null && targets.has(index)) {
      const move: Move = { from: selected, to: index };
      if (isOnline) {
        void online.handleMove({
          type: "hasami-shogi",
          from: move.from,
          to: move.to,
        });
        setSelected(null);
        return;
      }
      applyLocalMove(activeCore, move);
    } else if (activeCore.board[index] === activeCore.current) {
      setSelected(selected === index ? null : index);
    }
  }

  const boardForFx = activeCore?.board ?? state.board;
  const winnerForFx = activeCore?.result?.winner ?? null;
  const { fx, finale } = useHasamiShogiFx(boardForFx, winnerForFx);
  usePieceMoveSfx(boardForFx, {
    place: "wood-place",
    slide: "slide",
    landDelayMs: fx?.slideMs ?? 0,
    captureStepMs: 130,
  });

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart({ firstPlayer })}
        extra={
          <OnlineFirstPlayerPicker
            players={online.players}
            value={firstPlayer}
            onChange={online.isHost ? onFirstPlayerChange : undefined}
            readOnly={!online.isHost}
          />
        }
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="はさみ将棋"
        description="駒を縦横に滑らせ、相手の列を両端からはさむ2人用の伝統ゲーム。"
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) =>
          kind === "pvp" ? (
            <LocalFirstPlayerPicker
              value={localFirstChoice}
              onChange={setLocalFirstChoice}
            />
          ) : (
            <LocalCpuSetupExtra
              kind={kind}
              difficulty={cpuDifficulty}
              onDifficultyChange={setCpuDifficulty}
              humanSeat={humanSeatPreference}
              onHumanSeatChange={setHumanSeatPreference}
            />
          )
        }
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
      />
    );
  }

  if (!activeCore) return null;

  const { current, result } = activeCore;
  const roomPlayers = isOnline ? online.players : [];
  const boardFlipped = isOnline && online.mySeat === 1;
  const activeLastMove = isOnline ? onlineLastMove : lastMove;

  const action = (() => {
    if (cpuThinking) return "思考中…";
    if (isOnline && !online.isMyTurn) return "相手の手番です";
    if (selected === null) return "駒を選択";
    return "移動先を選択";
  })();

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  const isGameOver = result !== null;
  const winners =
    result == null
      ? null
      : result.winner === null
        ? []
        : [result.winner];

  return (
    <div className="mx-auto max-w-lg space-y-3">
      {isGameOver && winners !== null ? (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          draw={result!.winner === null}
          winnersLabel={
            result!.winner === null
              ? undefined
              : playWinnersLabel(isOnline, roomPlayers, winners)
          }
          {...replayProps}
          replayExtra={
            isOnline && online.isHost ? (
              <OnlineFirstPlayerPicker
                players={online.players}
                value={firstPlayer}
                onChange={onFirstPlayerChange}
              />
            ) : undefined
          }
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
          stats={`${activeCore.ply}/${LIMIT}手・取り ${activeCore.captured[0]}対${activeCore.captured[1]}`}
          action={action}
        />
      )}
      <p className="text-sm text-fg-muted">
        先手：歩　後手：と
        {boardFlipped ? " · 自分側を手前に表示" : ""}
      </p>
      <div data-board className={boardFrameClass("wood", "w-full p-1.5 sm:p-2.5")}>
        <div className="overflow-x-auto p-1" role="group" aria-label="盤面">
          <div
            className={`relative grid min-w-[396px] grid-cols-9 rounded-sm bg-board-line/80 ring-1 ring-board-ink/70 ${
              boardFlipped ? "rotate-180" : ""
            }`}
          >
            {activeCore.board.map((piece, index) => {
              const target = targets.has(index);
              const row = Math.floor(index / SIZE);
              const col = index % SIZE;
              const isSelected = selected === index;
              const justMoved = activeLastMove?.to === index;
              const animating = isHasamiFxTarget(fx, index);
              const isLast =
                justMoved || activeLastMove?.from === index;
              const highlight = isSelected
                ? SELECTED_RING_CLASS
                : target
                  ? LEGAL_CELL_RING_CLASS
                  : isLast
                    ? LAST_MOVE_RING_CLASS
                    : "";
              const label =
                piece === null
                  ? "空き"
                  : `${LABELS[piece]}の${piece === 0 ? "歩" : "と"}`;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={result !== null || !canAct}
                  aria-pressed={isSelected}
                  aria-label={`${row + 1}行${col + 1}列、${label}${target ? "、移動先" : ""}${isLast ? "、直前の一手" : ""}`}
                  onClick={() => selectCell(index)}
                  className={`relative grid aspect-square min-h-11 min-w-11 place-items-center border-b border-r border-board-line/70 bg-gradient-to-br from-board-kaya to-board-kaya-dark ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${highlight} ${target ? "hover:from-board-kaya-hi hover:to-board-kaya-hi-dark" : ""}`}
                >
                  <span
                    className={`contents ${boardFlipped ? "[&>*]:rotate-180" : ""}`}
                  >
                    {piece !== null ? (
                      <span
                        aria-hidden
                        className={`pointer-events-none relative h-[78%] w-[72%] drop-shadow-sm ${justMoved && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""}`}
                      >
                        <span
                          className={`absolute inset-0 grid place-items-center bg-board-line ${PIECE_SHAPE} ${piece === 1 ? "rotate-180" : ""}`}
                        >
                          <span
                            className={`absolute inset-px bg-gradient-to-br from-board-kaya-hi to-board-kaya-hi-dark ${PIECE_SHAPE}`}
                          />
                          <span className="relative translate-y-[12%] font-serif text-base font-bold leading-none text-board-ink sm:text-xl">
                            {piece === 0 ? "歩" : "と"}
                          </span>
                        </span>
                      </span>
                    ) : target ? (
                      <span
                        aria-hidden
                        className={`${LEGAL_DOT_CLASS} size-[20%]`}
                      />
                    ) : null}
                  </span>
                </button>
              );
            })}
            <HasamiShogiFxLayer fx={fx} finale={finale} />
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-fg-muted min-[450px]:hidden">
        盤面は横にスクロールできます。
      </p>
    </div>
  );
}
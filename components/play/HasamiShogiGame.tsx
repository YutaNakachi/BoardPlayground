"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { useCallback, useEffect, useState } from "react";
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

const REASONS = {
  "capture-lead": "取った駒の差が5枚以上になりました。",
  blocked: "次の手番の側に動かせる駒がありませんでした。",
  limit: "300手に達した時点の、取った駒の枚数で決着しました。",
};

type LocalPhase = "setup" | "playing" | "game-over";

function toCore(state: HasamiShogiOnlineState): HasamiShogiState {
  const { phase: _phase, ...core } = state;
  return core;
}

export function HasamiShogiGame() {
  const en = useEnglish();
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
  const applyLocalMove = useCallback(
    (snapshot: HasamiShogiState, move: Move) => {
      setPosition((position) => {
        if (position.state !== snapshot) return position;
        const next = applyHasamiShogiMove(snapshot, move);
        if (next === snapshot) return position;
        if (next.result) setLocalPhase("game-over");
        return { state: next, lastMove: move };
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
        title={en ? "Hasami Shogi" : "はさみ将棋"}
        description={en ? "Slide horizontally or vertically. Trap an enemy line between two pieces. Win by taking a five-piece lead." : "駒を縦横に滑らせ、相手の列を両端からはさむ2人用の伝統ゲーム。"}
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
  const activeLastMove = lastMove;

  const action = (() => {
    if (cpuThinking) return (en ? "Thinking…" : "思考中…");
    if (isOnline && !online.isMyTurn) return (en ? "Waiting for opponent" : "相手の手番です");
    if (selected === null) return (en ? "Pick a piece" : "駒を選択");
    return (en ? "Choose a square" : "移動先を選択");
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
          details={
            <p className="text-fg-muted">
              {en ? englishLabel(REASONS[result!.reason]) : result!.reason === "blocked" && result!.winner !== null
                ? `${playSeatLabel(isOnline, roomPlayers, 1 - result!.winner)}の動かせる駒がなくなりました。`
                : REASONS[result!.reason]}
            </p>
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
          stats={en ? `${activeCore.ply}/${LIMIT} · ${activeCore.captured[0]}–${activeCore.captured[1]}` : `${activeCore.ply}/${LIMIT}手・取り ${activeCore.captured[0]}対${activeCore.captured[1]}`}
          action={action}
        />
      )}
      <p className="text-sm text-fg-muted">
        {en ? `${isOnline ? playSeatLabel(true, roomPlayers, 0) : "Pink"}: A · ${isOnline ? playSeatLabel(true, roomPlayers, 1) : "Blue"}: B` : `${playSeatLabel(isOnline, roomPlayers, 0)}：歩・${playSeatLabel(isOnline, roomPlayers, 1)}：と`}
      </p>
      <div data-board className={boardFrameClass("wood", "w-full p-1.5 sm:p-2.5")}>
        <div className="p-1" role="group" aria-label={en ? "Board" : "盤面"}>
          <div
            className={`relative grid grid-cols-9 rounded-sm bg-board-line/80 ring-1 ring-board-ink/70 ${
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
                  ? (en ? "empty" : "空き")
                  : en ? (piece === 0 ? "A" : "B") : `${playSeatLabel(isOnline, roomPlayers, piece)}の${piece === 0 ? "歩" : "と"}`;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={result !== null || !canAct}
                  aria-pressed={isSelected}
                  aria-label={`${en ? `Row ${row + 1}, column ${col + 1}, ` : `${row + 1}行${col + 1}列、`}${label}${target ? (en ? ", destination" : "、移動先") : ""}${isLast ? (en ? ", last move" : "、直前の一手") : ""}`}
                  onClick={() => selectCell(index)}
                  className={`relative grid aspect-square min-w-0 place-items-center border-b border-r border-board-line/70 bg-gradient-to-br from-board-kaya to-board-kaya-dark ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${highlight} ${target ? "hover:from-board-kaya-hi hover:to-board-kaya-hi-dark" : ""}`}
                >
                  <span className="contents">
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
                            {en ? (piece === 0 ? "A" : "B") : (piece === 0 ? "歩" : "と")}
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
    </div>
  );
}

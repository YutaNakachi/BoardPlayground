"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import { useEnglish } from "@/hooks/useEnglish";
import { englishLabel } from "@/lib/i18n/play";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  BOARD_ACTIONS_CLASS,
  CELL_FOCUS_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import type { NimState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import {
  playSeatDisplayName,
  playSeatLabel,
  playWinnersLabel,
} from "@/lib/local-seat-label";
import type { PlayMode } from "@/lib/online/types";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { chooseNimMove } from "@/lib/play/ai/nim";
import {
  initialNim,
  NIM_HEAPS,
  nimOver,
  takeNim,
  type Player,
} from "@/lib/play/nim";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { playSfx, useSfxOnChange } from "@/hooks/useSfx";

type LocalPhase = "setup" | "playing" | "game-over";

export function NimGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("nim");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [heaps, setHeaps] = useState<number[]>(initialNim);
  const [current, setCurrent] = useState<Player>(0);
  const [selectedHeap, setSelectedHeap] = useState<number | null>(null);
  /** 表示専用：「n個取る」ボタンにホバー中の n（取られる石を薄く表示） */
  const [hoverTake, setHoverTake] = useState<number | null>(null);
  const [winner, setWinner] = useState<Player | null>(null);

  const isOnlinePlay =
    online.phase === "playing" || online.phase === "finished";

  const {
    matchKind,
    cpuDifficulty,
    setCpuDifficulty,
    humanTurn,
    cpuThinking,
    cpuSeat,
    prepareLocalStart,
    humanSeat,
    humanSeatPreference,
    setHumanSeatPreference,
  } = useLocalCpuMatch({
    mode,
    setPlayMode,
    isOnline: isOnlinePlay,
    localActive: localPhase === "playing" || localPhase === "game-over",
    gameOver: localPhase === "game-over",
    turnPlayer: current,
  });

  const localSnapshotRef = useStateRef({ heaps, current });

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      prepareLocalStart(kind);
      setHeaps(initialNim());
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setCurrent(starter);
      setSelectedHeap(null);
      setWinner(null);
      setLocalPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
  );

  const applyCpuNim = useCallback(
    (
      snapshot: { heaps: number[]; current: Player },
      move: { heapIndex: number; count: number }
    ) => {
      if (localPhase !== "playing") return;
      const next = takeNim(snapshot.heaps, move.heapIndex, move.count);
      if (!next) return;
      setHeaps(next);
      setSelectedHeap(null);
      if (nimOver(next)) {
        setWinner(snapshot.current);
        setLocalPhase("game-over");
        return;
      }
      setCurrent(snapshot.current === 0 ? 1 : 0);
    },
    [localPhase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state: { heaps, current },
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseNimMove(snapshot.heaps, snapshot.current, difficulty, cpuSeat),
    applyMove: applyCpuNim,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as NimState | null;

  const activeHeaps = isOnline && onlineState ? onlineState.heaps : heaps;
  const activeCurrent = isOnline && onlineState ? onlineState.current : current;
  // 石を取る音（取った数だけ小さくカチカチ。最大 5 回）
  useSfxOnChange(activeHeaps.join(","), (next, prev) => {
    const a = prev.split(",").map(Number);
    const b = next.split(",").map(Number);
    if (a.length !== b.length) return;
    let taken = 0;
    for (let i = 0; i < a.length; i++) {
      if (b[i]! > a[i]!) return; // 増えた = リセット・新しい対局
      taken += a[i]! - b[i]!;
    }
    for (let i = 0; i < Math.min(5, taken); i++) {
      playSfx("stone-place", { delayMs: i * 70, volume: 0.7 });
    }
  });
  const activeWinner = isOnline && onlineState ? onlineState.winner : winner;
  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : localPhase === "game-over"
        ? "game-over"
        : localPhase === "playing"
          ? "playing"
          : "setup";

  const take = useCallback(
    (heapIndex: number, count: number) => {
      if (isOnline) {
        if (!online.isMyTurn || activePhase !== "playing") return;
        void online.handleMove({ type: "nim", heapIndex, count });
        setSelectedHeap(null);
        return;
      }
      if (localPhase !== "playing") return;
      const next = takeNim(heaps, heapIndex, count);
      if (!next) return;
      setHeaps(next);
      setSelectedHeap(null);
      if (nimOver(next)) {
        setWinner(current);
        setLocalPhase("game-over");
        return;
      }
      setCurrent(current === 0 ? 1 : 0);
    },
    [isOnline, online, activePhase, localPhase, heaps, current]
  );

  const previousHeaps = useRef<number[] | null>(null);
  const [departing, setDeparting] = useState<{ from: number[]; to: number[] } | null>(null);
  useLayoutEffect(() => {
    const before = previousHeaps.current;
    previousHeaps.current = activePhase === "setup" ? null : activeHeaps;
    if (
      before &&
      before.some((count, index) => count > activeHeaps[index]) &&
      before.every((count, index) => count >= activeHeaps[index])
    ) {
      setDeparting({ from: before, to: activeHeaps });
    } else {
      setDeparting(null);
    }
  }, [activeHeaps, activePhase]);
  const lastStone = activeHeaps.reduce((sum, count) => sum + count, 0) === 1;

  const winners = useMemo(() => {
    if (activePhase !== "game-over" || activeWinner === null) return null;
    return [activeWinner];
  }, [activePhase, activeWinner]);

  const roomPlayers = isOnline ? online.players : [];

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setMode("local");
    setSelectedHeap(null);
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") || online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  const isGameOver = activePhase === "game-over" && winners !== null;
  const canInteract =
    (isOnline ? online.isMyTurn : humanTurn) && !isGameOver && !cpuThinking;
  const selectedCount = selectedHeap === null ? 0 : activeHeaps[selectedHeap];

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
    const playOptions = en
      ? onlineEnabled
        ? "Play the CPU alone, or a friend on this device or online. "
        : "Play the CPU alone, or a friend on this device. "
      : onlineEnabled
      ? "1人ならCPU対戦、友だちとは同じ画面やオンラインで対戦できます。"
      : "1人ならCPU対戦、友だちとは同じ画面で対戦できます。";
    return (
      <OnlineSetupPanel
        title={en ? "Nim" : "ニム"}
        description={en ? `${playOptions}On your turn, pick one pile and take one or more stones from it. Take the last stone to win.` : `${playOptions}手番ごとに山を1つ選び、石を1個以上取ります。最後の石を取った方の勝ちです。`}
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

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  const turnStyle = getPlayerTurnStyle(activeCurrent);

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && winners && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          winnersLabel={playWinnersLabel(isOnline, roomPlayers, winners)}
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
              {en ? (
                `${isOnline ? playSeatDisplayName(isOnline, roomPlayers, Number(activeWinner)) : englishLabel(playSeatDisplayName(isOnline, roomPlayers, Number(activeWinner)))} took the last stone and wins.`
              ) : (<>
              最後の石を取った{" "}
              {playSeatDisplayName(
                isOnline,
                roomPlayers,
                Number(activeWinner)
              )}{" "}
              の勝ちです。
              </>)}
            </p>
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={activeCurrent}
          playerLabel={localCpuTurnLabel(matchKind, activeCurrent, humanSeat,
          playSeatLabel(isOnline, roomPlayers, activeCurrent)
        )}
          action={
            cpuThinking
              ? (en ? "CPU thinking…" : "CPUの手番…")
              : isOnline && !online.isMyTurn
                ? (en ? "Waiting for opponent" : "相手の手番です")
                : selectedHeap === null
                  ? (en ? "Pick a pile" : "山を選ぶ")
                  : en
                    ? `How many from pile ${selectedHeap + 1}?`
                    : `${selectedHeap + 1}番の山から何個取る？`
          }
        />
      )}

      <div data-board className={boardFrameClass("slate", "grid max-w-2xl grid-cols-3 gap-2 p-2 sm:gap-3 sm:p-3")}>
        {activeHeaps.map((count, index) => {
          const selected = selectedHeap === index;
          const removing = selected && hoverTake !== null ? hoverTake : 0;
          const before = departing?.to === activeHeaps ? departing.from[index] : count;
          return (
            <button
              key={index}
              type="button"
              disabled={!canInteract || count === 0}
              onClick={() => setSelectedHeap(index)}
              aria-pressed={selected}
              aria-label={en ? `Pile ${index + 1} (${count} ${count === 1 ? "stone" : "stones"})` : `山 ${index + 1}（${count}個）`}
              className={`flex flex-col items-center rounded-xl border px-2 pb-3 pt-2 transition motion-reduce:transition-none ${CELL_FOCUS_CLASS} ${
                selected
                  ? `${turnStyle.sectionBorder} ${turnStyle.sectionBg} shadow-[0_0_18px_rgba(255,255,255,0.06)]`
                  : "border-surface-border bg-surface-base/60 enabled:hover:border-white/25 enabled:hover:bg-surface-overlay/60"
              } disabled:cursor-default disabled:opacity-50`}
            >
              <span className="text-xs text-fg-muted">{en ? "Pile" : "山"} {index + 1}</span>
              {/* 石の山（下から積む） */}
              <span className="mt-2 flex min-h-[5.5rem] w-full max-w-[5.5rem] flex-wrap-reverse content-start items-end justify-center gap-1 sm:min-h-[6rem]">
                {Array.from({ length: Math.max(count, before) }, (_, i) => (
                  <span
                    key={i < count ? i : `${count}-departing-${i}`}
                    style={{ animationDelay: i >= count ? `${(i - count) * 28}ms` : undefined }}
                    className={`inline-block h-4 w-4 rounded-full bg-board-stone shadow-[0_2px_3px_rgba(0,0,0,0.5)] transition-opacity motion-reduce:transition-none sm:h-5 sm:w-5 ${
                      i >= count
                        ? "nim-departing pointer-events-none motion-reduce:invisible"
                        : lastStone
                          ? "nim-last ring-2 ring-accent"
                          : i >= count - removing ? "opacity-25 ring-2 ring-red-400/70" : ""
                    }`}
                    aria-hidden
                  />
                ))}
              </span>
              <span className="mt-2 font-display text-2xl font-extrabold tabular-nums sm:text-3xl">{count}</span>
            </button>
          );
        })}
      </div>

      <div className={BOARD_ACTIONS_CLASS}>
        {selectedHeap !== null && selectedCount > 0 && canInteract
          ? Array.from({ length: selectedCount }, (_, i) => i + 1).map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => {
                  setHoverTake(null);
                  take(selectedHeap, count);
                }}
                onMouseEnter={() => setHoverTake(count)}
                onMouseLeave={() => setHoverTake(null)}
                onFocus={() => setHoverTake(count)}
                onBlur={() => setHoverTake(null)}
                className="btn-secondary min-h-11 rounded-full px-4 text-sm"
              >
                {en ? `Take ${count}` : `${count}個取る`}
              </button>
            ))
          : null}
      </div>

      <p className="text-center text-xs text-fg-subtle">
        {en ? `Starts with three piles of ${NIM_HEAPS.join(", ")} stones.` : `初期配置は${NIM_HEAPS.join("・")}個の3山です。`}
      </p>
      <style jsx>{`
        @media (prefers-reduced-motion: no-preference) {
          .nim-departing {
            animation: nim-scatter 440ms ease-out both;
            --scatter: -14px;
          }
          .nim-departing:nth-child(even) { --scatter: 14px; }
          .nim-last { animation: nim-heartbeat 1.35s ease-in-out 3; }
        }
        @keyframes nim-scatter {
          28% { transform: translateY(-13px) scale(1.18); }
          100% { transform: translate(var(--scatter), -30px) scale(.45); opacity: 0; }
        }
        @keyframes nim-heartbeat {
          25% { transform: scale(1.24); }
          45% { transform: scale(1); }
          62% { transform: scale(1.14); }
        }
      `}</style>
    </div>
  );
}

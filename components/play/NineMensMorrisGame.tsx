"use client";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useMemo, useState } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { SetupPanel } from "@/components/play/shared/SetupPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  CELL_FOCUS_CLASS,
  PIECE_IN_CLASS,
  PIECE_TRANSITION_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  MorrisFxLayer,
  MorrisMillGlow,
  isMorrisFxTarget,
  useMorrisFx,
} from "@/components/play/nine-mens-morris/MorrisFx";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import { localSeatLabel } from "@/lib/local-seat-label";
import type { PlayMode } from "@/lib/online/types";
import { chooseMorrisMove } from "@/lib/play/ai/nine-mens-morris";
import type { BinaryPlayer, CpuDifficulty } from "@/lib/play/cpu/types";
import { playerPieceClasses } from "@/lib/player-colors";
import {
  clickMorris,
  initialMorrisState,
  MORRIS_LINES,
  MORRIS_XY,
  morrisCanMove,
  morrisIsFlying,
  morrisLegalDestinations,
  morrisRemovable,
  type MorrisState,
} from "@/lib/play/nine-mens-morris";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";

type Phase = "setup" | "playing";

const isEmptyPoint = (owner: MorrisState["board"][number]) => owner === null;

export function NineMensMorrisGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const [mode] = useState<PlayMode>("local");
  const [phase, setPhase] = useState<Phase>("setup");
  const [state, setState] = useState<MorrisState>(initialMorrisState);

  const {
    matchKind,
    cpuDifficulty,
    setCpuDifficulty,
    humanTurn,
    cpuThinking,
    cpuSeat,
    prepareLocalStart,
    humanSeat,
  } = useLocalCpuMatch({
    mode,
    setPlayMode,
    isOnline: false,
    localActive: phase === "playing",
    gameOver: state.over,
    turnPlayer: state.current,
  });

  const localSnapshotRef = useStateRef(state);
  const lastPlaced = useLastPlaced(state.board, isEmptyPoint);
  const { fx, finale } = useMorrisFx(
    state.board,
    phase === "playing" && state.over ? state.winners : null
  );
  // 置く・動かす・取る音。ミルができたらチャイム
  usePieceMoveSfx(state.board, {
    place: "stone-place",
    slide: "slide",
    landDelayMs: fx?.kind === "move" ? 300 : 0,
  });
  useSfxOnChange(fx?.id ?? null, () => {
    if (fx && fx.mills.length > 0) playSfx("reveal", { delayMs: fx.kind === "move" ? 380 : 120 });
  });

  const startGame = useCallback(
    (kind: LocalMatchSetupKind, difficulty: CpuDifficulty, seat: BinaryPlayer) => {
      setCpuDifficulty(difficulty);
      recordLocalPlay();
      prepareLocalStart(kind, seat);
      setState(initialMorrisState());
      setPhase("playing");
    },
    [setCpuDifficulty, recordLocalPlay, prepareLocalStart]
  );

  const applyCpuMorris = useCallback(
    (snapshot: MorrisState, action: { point: number }) => {
      if (phase !== "playing" || snapshot.over) return;
      setState(clickMorris(snapshot, action.point));
    },
    [phase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseMorrisMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuMorris,
    canActOnSnapshot: (snapshot) =>
      !snapshot.over && snapshot.current === cpuSeat,
  });

  const dests = useMemo(() => {
    if (state.selected == null || state.removing) return [];
    return morrisLegalDestinations(state, state.selected);
  }, [state]);

  const removable = useMemo(() => {
    if (!state.removing) return [];
    const opponent = state.current === 0 ? 1 : 0;
    return morrisRemovable(state.board, opponent);
  }, [state]);

  const onPoint = useCallback(
    (index: number) => {
      if (phase !== "playing" || state.over || !humanTurn || cpuThinking) return;
      setState((prev) => clickMorris(prev, index));
    },
    [phase, state.over, humanTurn, cpuThinking]
  );

  const backToSetup = useCallback(() => {
    setPhase("setup");
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);
  usePlaySetupNavigation(phase === "setup", backToSetup);

  if (phase === "setup") {
    return (
      <SetupPanel
        title="ナイン・メンズ・モリス"
        description="各9個の駒を点に置き、隣へ動かして3つ並べます。並べたら相手の駒を1つ外します。"
        playerCount={2}
        playerOptions={[2]}
        onPlayerCount={() => {}}
        onStart={startGame}
      />
    );
  }

  const isGameOver = state.over;
  const winners = isGameOver ? state.winners : null;

  const placing = state.toPlace[state.current] > 0;
  const flying = morrisIsFlying(state, state.current);
  const right = state.removing
    ? "相手の駒を外す"
    : placing
      ? "空点に置く"
      : flying
        ? "飛行（空点へ）"
        : "駒を動かして3つ並べる";

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && winners && (
        <ResultPanel
          variant="inline"
          winners={winners}
          onReplay={() => setPhase("setup")}
          details={
            <p className="text-fg-muted">
              {state.notice ?? "相手の駒が足りないか、動けなくなりました。"}
            </p>
          }
        />
      )}

      {!isGameOver && (
      <TurnBanner
        playerIndex={state.current}
        playerLabel={localCpuTurnLabel(matchKind, state.current, humanSeat,
          localSeatLabel(state.current)
        )}
        action={cpuThinking ? "CPUの手番…" : right}
        notice={state.notice ?? undefined}
      />
      )}

      <div data-board className={boardFrameClass("wood", "w-full max-w-md p-3 sm:p-4")}>
      <div className="relative aspect-square w-full">
        <svg viewBox="0 0 300 300" className="h-full w-full text-board-ink/80" aria-hidden>
          {MORRIS_LINES.map(([a, b], i) => (
            <line
              key={i}
              x1={MORRIS_XY[a][0]}
              y1={MORRIS_XY[a][1]}
              x2={MORRIS_XY[b][0]}
              y2={MORRIS_XY[b][1]}
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
            />
          ))}
        </svg>
        <MorrisMillGlow fx={fx} />
        {MORRIS_XY.map(([x, y], index) => {
          const owner = state.board[index];
          const isDest = dests.includes(index);
          const canRemove = removable.includes(index);
          const selected = state.selected === index;
          const isLast = lastPlaced.has(index);
          const animating = isMorrisFxTarget(fx, index);
          return (
            <button
              key={index}
              type="button"
              onClick={() => onPoint(index)}
              style={{ left: `${(x / 300) * 100}%`, top: `${(y / 300) * 100}%` }}
              className={`absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full sm:h-10 sm:w-10 ${CELL_FOCUS_CLASS} ${
                selected ? "ring-2 ring-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.6)]" : ""
              } ${isDest ? "ring-2 ring-lime-300" : ""} ${
                canRemove ? "ring-2 ring-red-400 shadow-[0_0_12px_rgba(248,113,113,0.6)]" : ""
              } ${isLast && !selected && !isDest && !canRemove ? "ring-2 ring-amber-100/70" : ""}`}
              aria-label={
                owner === 0
                  ? `${localSeatLabel(0)}の駒${canRemove ? "（取れる）" : ""}${isLast ? "（直前の一手）" : ""}`
                  : owner === 1
                    ? `${localSeatLabel(1)}の駒${canRemove ? "（取れる）" : ""}${isLast ? "（直前の一手）" : ""}`
                    : isDest
                      ? "移動先"
                      : "空点"
              }
            >
              <span
                className={`flex items-center justify-center rounded-full ${PIECE_TRANSITION_CLASS} ${
                  owner === null
                    ? isDest
                      ? "h-4 w-4 bg-lime-300/90 shadow-[0_0_0_2px_rgba(0,0,0,0.35)] sm:h-5 sm:w-5"
                      : "h-3 w-3 bg-board-ink/80 ring-1 ring-board-kaya/30 sm:h-3.5 sm:w-3.5"
                    : `h-7 w-7 sm:h-8 sm:w-8 ${playerPieceClasses(owner)} ${isLast && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""} ${selected ? "scale-110" : ""}`
                }`}
              />
            </button>
          );
        })}
        <MorrisFxLayer fx={fx} finale={finale} />
      </div>
      </div>

    </div>
  );
}

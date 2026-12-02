"use client";

import { localSeatLabel } from "@/lib/local-seat-label";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useMemo, useState } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { SetupPanel } from "@/components/play/shared/SetupPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import type { PlayMode } from "@/lib/online/types";
import { chooseShogiMove } from "@/lib/play/ai/shogi";
import type { BinaryPlayer, CpuDifficulty } from "@/lib/play/cpu/types";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  applyShogiMove,
  initialShogiState,
  isShogiKingInCheck,
  shogiHandLabel,
  shogiMoves,
  shogiPieceLabel,
  shogiStatus,
  type Droppable,
  type ShogiMove,
  type ShogiState,
} from "@/lib/play/shogi";

type Phase = "setup" | "playing" | "game-over";

export function ShogiGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const [mode] = useState<PlayMode>("local");
  const [phase, setPhase] = useState<Phase>("setup");
  const [state, setState] = useState<ShogiState>(initialShogiState);
  const [selected, setSelected] = useState<number | null>(null);
  const [dropPiece, setDropPiece] = useState<Droppable | null>(null);
  const [winner, setWinner] = useState<number | null>(null);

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
    localActive: phase === "playing" || phase === "game-over",
    gameOver: phase === "game-over",
    turnPlayer: state.current,
  });

  const localSnapshotRef = useStateRef(state);

  const startGame = useCallback(
    (kind: LocalMatchSetupKind, difficulty: CpuDifficulty, seat: BinaryPlayer) => {
      setCpuDifficulty(difficulty);
      recordLocalPlay();
      prepareLocalStart(kind, seat);
      setState(initialShogiState());
      setSelected(null);
      setDropPiece(null);
      setWinner(null);
      setPhase("playing");
    },
    [setCpuDifficulty, recordLocalPlay, prepareLocalStart]
  );

  const moves = useMemo(
    () => (phase === "playing" ? shogiMoves(state) : []),
    [phase, state]
  );

  const destinations = useMemo(() => {
    if (dropPiece) {
      return moves.filter((m) => m.kind === "drop" && m.piece === dropPiece);
    }
    if (selected == null) return [];
    return moves.filter((m) => m.kind === "move" && m.from === selected);
  }, [moves, selected, dropPiece]);

  const currentPlayer = state.current;
  const inCheck = useMemo(
    () => phase === "playing" && isShogiKingInCheck(state.board, currentPlayer),
    [phase, state.board, currentPlayer]
  );

  const finishIfNeeded = useCallback((next: ShogiState) => {
    const status = shogiStatus(next);
    if (status.kind === "checkmate") {
      setWinner(status.winner);
      setPhase("game-over");
      return true;
    }
    return false;
  }, []);

  const apply = useCallback(
    (move: ShogiMove) => {
      const next = applyShogiMove(state, move);
      setState(next);
      setSelected(null);
      setDropPiece(null);
      finishIfNeeded(next);
    },
    [state, finishIfNeeded]
  );

  const applyCpuShogi = useCallback(
    (snapshot: ShogiState, move: ShogiMove) => {
      if (phase !== "playing") return;
      const next = applyShogiMove(snapshot, move);
      setState(next);
      setSelected(null);
      setDropPiece(null);
      finishIfNeeded(next);
    },
    [phase, finishIfNeeded]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseShogiMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuShogi,
    canActOnSnapshot: (snapshot) => snapshot.current === cpuSeat,
  });

  const onSquare = useCallback(
    (index: number) => {
      if (phase !== "playing" || !humanTurn || cpuThinking) return;
      const dest = destinations.find((m) => m.to === index);
      if (dest) {
        apply(dest);
        return;
      }
      if (dropPiece) return;
      const piece = state.board[index];
      if (!piece || piece.player !== currentPlayer) {
        setSelected(null);
        return;
      }
      if (!moves.some((m) => m.kind === "move" && m.from === index)) return;
      setSelected(index);
    },
    [
      phase,
      destinations,
      apply,
      dropPiece,
      state.board,
      currentPlayer,
      moves,
      humanTurn,
      cpuThinking,
    ]
  );

  const onHandPiece = useCallback(
    (piece: Droppable) => {
      if (phase !== "playing" || !humanTurn || cpuThinking) return;
      if (state.hands[currentPlayer][piece] <= 0) return;
      setSelected(null);
      setDropPiece((prev) => (prev === piece ? null : piece));
    },
    [phase, state.hands, currentPlayer, humanTurn, cpuThinking]
  );

  const backToSetup = useCallback(() => {
    setPhase("setup");
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);
  usePlaySetupNavigation(phase === "setup", backToSetup);

  if (phase === "setup") {
    return (
      <SetupPanel
        title="将棋"
        description="9×9の本将棋です。持ち駒の打ち込みと成りに対応。敵陣に入った駒は自動で成ります。"
        playerCount={2}
        playerOptions={[2]}
        onPlayerCount={() => {}}
        onStart={startGame}
      />
    );
  }

  const isGameOver = phase === "game-over" && winner !== null;
  const winners = isGameOver ? [winner!] : null;

  const current = state.current;
  const hand = state.hands[current];
  const droppables = (Object.keys(hand) as Droppable[]).filter((p) => hand[p] > 0);

  return (
    <div className="space-y-6">
      {isGameOver && winners && (
        <ResultPanel
          variant="inline"
          winners={winners}
          onReplay={() => setPhase("setup")}
          details={<p className="text-fg-muted">王手のまま合法手がなくなりました。</p>}
        />
      )}

      {!isGameOver && (
      <TurnBanner
        playerIndex={current}
        playerLabel={localCpuTurnLabel(matchKind, current, humanSeat,
          localSeatLabel(current)
        )}
        action={
          cpuThinking
            ? "CPUの手番…"
            : inCheck
              ? "王手"
              : dropPiece
                ? `${shogiHandLabel(dropPiece)}を打つ`
                : undefined
        }
      />
      )}

      <section className="rounded-xl border border-surface-border bg-surface-raised p-3">
        <h3 className="mb-2 text-sm font-medium text-fg-muted">持ち駒（{localSeatLabel(current)}）</h3>
        <div className="flex flex-wrap gap-2">
          {droppables.length === 0 ? (
            <span className="text-sm text-fg-subtle">なし</span>
          ) : (
            droppables.map((piece) => {
              const style = getPlayerTurnStyle(current);
              const active = dropPiece === piece;
              return (
                <button
                  key={piece}
                  type="button"
                  onClick={() => onHandPiece(piece)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium sm:px-3 sm:text-sm ${
                    active
                      ? `${style.sectionBorder} ${style.sectionBg} ring-1 ${style.sectionRing}`
                      : "border-surface-border bg-surface"
                  }`}
                >
                  {shogiHandLabel(piece)} ×{hand[piece]}
                </button>
              );
            })
          )}
        </div>
      </section>

      <div className="mx-auto grid max-w-lg grid-cols-9 gap-px overflow-hidden rounded-xl border border-surface-border bg-amber-900/40 p-1">
        {state.board.map((piece, index) => {
          const isDest = destinations.some((m) => m.to === index);
          const isFrom = selected === index;
          const pieceStyle = piece ? getPlayerTurnStyle(piece.player) : null;
          const promoted = piece?.promoted && piece.type !== "K" && piece.type !== "G";
          return (
            <button
              key={index}
              type="button"
              onClick={() => onSquare(index)}
              className={`relative flex aspect-square min-h-8 items-center justify-center bg-amber-100/90 sm:min-h-10 ${
                isFrom ? "ring-2 ring-inset ring-accent" : ""
              } ${isDest ? "ring-2 ring-inset ring-lime-400" : ""}`}
              aria-label={piece ? shogiPieceLabel(piece) : isDest ? "移動先" : "空マス"}
            >
              {piece ? (
                <span
                  className={`text-[10px] font-bold leading-none sm:text-xs ${
                    piece.player === 1 ? "rotate-180" : ""
                  } ${pieceStyle?.label ?? "text-slate-900"} ${promoted ? "text-rose-800" : ""}`}
                >
                  {shogiPieceLabel(piece)}
                </span>
              ) : isDest ? (
                <span className="h-1.5 w-1.5 rounded-full bg-lime-500/80 sm:h-2 sm:w-2" />
              ) : null}
            </button>
          );
        })}
      </div>

    </div>
  );
}

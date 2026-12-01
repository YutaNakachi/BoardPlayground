"use client";

import { useCallback, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { LocalCpuHumanSeatPicker } from "@/components/play/shared/LocalCpuHumanSeatPicker";
import {
  PlayModeLocalMatchTabs,
  type LocalMatchSetupKind,
} from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  PlaySetupCard,
  PlaySetupSection,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  boardFrameClass,
  CELL_FOCUS_CLASS,
  CELL_HOVER_CLASS,
  LEGAL_CELL_RING_CLASS,
  PIECE_IN_CLASS,
  PLAY_STACK_CLASS,
} from "@/components/play/shared/board-ui";
import { GivenFourWinGlow } from "@/components/play/given-four/GivenFourFx";
import { PieceGlyph } from "@/components/play/given-four/PieceGlyph";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
} from "@/hooks/useLocalCpuMatch";
import { playSfx, useSfxOnChange } from "@/hooks/useSfx";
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

const LABELS = ["プレイヤー1", "プレイヤー2"] as const;

export function GivenFourGame() {
  const { playMode, recordLocalPlay, setPlayMode } = usePlayPage();
  const [started, setStarted] = useState(false);
  const [setupKind, setSetupKind] = useState<LocalMatchSetupKind>("pvp");
  const [squareWins, setSquareWins] = useState(false);
  const [firstPlayer, setFirstPlayer] = useState<Player>(0);
  const [state, setState] = useState<GivenFourState>(() => initialGivenFour());
  const [lastPlaced, setLastPlaced] = useState<number | null>(null);

  const {
    cpuDifficulty,
    setCpuDifficulty,
    cpuThinking,
    humanSeat,
    setHumanSeat,
    humanTurn,
    isCpuMatch,
    prepareLocalStart,
  } = useLocalCpuMatch({
    mode: playMode.mode,
    setPlayMode,
    isOnline: false,
    localActive: started,
    gameOver: state.result !== null,
    turnPlayer: state.current,
  });

  const backToSetup = useCallback(() => {
    setStarted(false);
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);
  usePlaySetupNavigation(!started, backToSetup);

  const stateRef = useStateRef(state);

  const applyMove = useCallback(
    (snapshot: GivenFourState, move: GivenFourMove) => {
      const next = applyGivenFourMove(snapshot, move);
      if (next === snapshot) return;
      if (move.type === "place") setLastPlaced(move.index);
      setState((current) => (current === snapshot ? next : current));
    },
    []
  );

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
    setState(
      initialGivenFour({
        squareWins,
        firstPlayer: setupKind === "pvp" ? firstPlayer : 0,
      })
    );
    setLastPlaced(null);
    setStarted(true);
  }

  useSfxOnChange(state.ply, (ply, prev) => {
    if (typeof prev === "number" && ply > prev) playSfx("wood-place");
  });
  useSfxOnChange(state.holding, (holding, prev) => {
    if (holding !== null && prev === null) playSfx("tap");
  });
  useSfxOnChange(state.result, (result) => {
    if (result?.kind === "win") playSfx("win");
    else if (result?.kind === "draw") playSfx("draw");
  });

  function onCell(index: number) {
    if (state.result || !humanTurn || state.phase !== "place") return;
    applyMove(state, { type: "place", index });
  }

  function onPoolPiece(piece: number) {
    if (state.result || !humanTurn || state.phase !== "give") return;
    applyMove(state, { type: "give", piece });
  }

  if (!started) {
    return (
      <PlaySetupCard
        title="渡す四目"
        description={`${UNOFFICIAL} 相手から渡された駒を4×4に置き、性質が揃う4並びを作った方が勝ちです。`}
      >
        <PlayModeLocalMatchTabs
          kind={setupKind}
          onKindChange={setSetupKind}
          cpuSupported
        />
        <PlaySetupSection
          label="上級ルール"
          hint="オンにすると、隣り合う2×2の正方形4マスも勝ちになります。"
        >
          <div className="flex justify-center gap-2">
            <button
              type="button"
              aria-pressed={!squareWins}
              className={setupPillClass(!squareWins)}
              onClick={() => setSquareWins(false)}
            >
              オフ
            </button>
            <button
              type="button"
              aria-pressed={squareWins}
              className={setupPillClass(squareWins)}
              onClick={() => setSquareWins(true)}
            >
              2×2も勝ち
            </button>
          </div>
        </PlaySetupSection>
        {setupKind === "pvp" ? (
          <PlaySetupSection label="先手">
            <div className="flex justify-center gap-2">
              <button
                type="button"
                className={setupPillClass(firstPlayer === 0)}
                onClick={() => setFirstPlayer(0)}
              >
                プレイヤー1
              </button>
              <button
                type="button"
                className={setupPillClass(firstPlayer === 1)}
                onClick={() => setFirstPlayer(1)}
              >
                プレイヤー2
              </button>
            </div>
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
              humanSeat={humanSeat}
              onHumanSeatChange={setHumanSeat}
            />
          </>
        )}
        <button className="btn-primary btn-lg" type="button" onClick={startGame}>
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  const { current, result, phase, holding, pool } = state;
  const playerLabel = (player: Player) =>
    isCpuMatch
      ? `${player === humanSeat ? "あなた" : "CPU"}（${LABELS[player]}）`
      : LABELS[player];

  const winLine = result?.kind === "win" ? result.line : null;
  const winShared =
    result?.kind === "win" && winLine
      ? sharedTraitLabels(state.board[winLine.cells[0]!]!, winLine.shared)
      : [];

  const action = cpuThinking
    ? "思考中…"
    : phase === "place"
      ? "置く場所を選んでください"
      : "相手に渡す駒を選んでください";

  const placeTargets = new Set(
    phase === "place" ? givenFourMoves(state).map((m) => (m.type === "place" ? m.index : -1)) : []
  );

  return (
    <div className={`${PLAY_STACK_CLASS} mx-auto max-w-4xl`}>
      {result ? (
        <ResultPanel
          variant="inline"
          winners={result.kind === "win" ? [result.winner] : []}
          winnersLabel={
            result.kind === "win" ? playerLabel(result.winner) : undefined
          }
          draw={result.kind === "draw"}
          details={
            result.kind === "win" ? (
              <p className="text-fg-muted">
                揃った性質：
                <span className="font-semibold text-accent">{winShared.join("・")}</span>
              </p>
            ) : (
              <p className="text-fg-muted">盤が埋まりましたが、性質共有の4並びはありません。</p>
            )
          }
          onReplay={startGame}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={current}
          playerLabel={playerLabel(current)}
          stats={state.squareWins ? "上級：2×2あり" : undefined}
          action={action}
        />
      )}

      <div className="flex flex-col items-center gap-2">
        <p className="text-xs text-fg-muted">いま置く駒</p>
        <div className="flex min-h-[5.5rem] items-center justify-center rounded-2xl border border-surface-border bg-surface-overlay/60 px-6 py-3">
          {holding !== null ? (
            <PieceGlyph piece={holding} size="lg" className={PIECE_IN_CLASS} />
          ) : (
            <span className="text-sm text-fg-subtle">（渡されるのを待っています）</span>
          )}
        </div>
      </div>

      <div className="flex w-full flex-col items-stretch gap-4 md:flex-row md:items-start md:justify-center">
        <div
          data-board
          className={boardFrameClass("slate", "relative w-full max-w-sm shrink-0 p-2 sm:p-3")}
        >
          <GivenFourWinGlow line={winLine} size={SIZE} />
          <div
            className="relative grid aspect-square w-full gap-1"
            style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }}
            role="grid"
            aria-label="4×4の盤"
          >
            {state.board.map((piece, index) => {
              const row = Math.floor(index / SIZE);
              const col = index % SIZE;
              const canPlace = placeTargets.has(index) && humanTurn && !result;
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
                    "relative flex aspect-square items-center justify-center rounded-lg bg-surface-base/70",
                    CELL_FOCUS_CLASS,
                    canPlace ? `${CELL_HOVER_CLASS} ${LEGAL_CELL_RING_CLASS} cursor-pointer` : "",
                    justPlaced && !highlighted ? "ring-2 ring-inset ring-amber-200/80" : "",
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
                      className={justPlaced ? PIECE_IN_CLASS : ""}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex w-full min-w-0 flex-col gap-2 md:max-w-xs lg:max-w-sm">
          <p className="text-center text-xs text-fg-muted md:text-left">
            渡す前の駒置き場（残り{pool.length}）
          </p>
          <div
            className="grid grid-cols-4 gap-1.5 rounded-2xl border border-surface-border bg-surface-raised/80 p-2 sm:grid-cols-4 md:grid-cols-4"
            role="list"
            aria-label="残りの駒"
          >
            {pool.map((piece) => {
              const canGive = phase === "give" && humanTurn && !result;
              return (
                <button
                  key={piece}
                  type="button"
                  role="listitem"
                  disabled={!canGive}
                  aria-label={`${pieceAriaLabel(piece)}${canGive ? "、渡す" : ""}`}
                  onClick={() => onPoolPiece(piece)}
                  className={[
                    "flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1",
                    CELL_FOCUS_CLASS,
                    canGive
                      ? `${CELL_HOVER_CLASS} cursor-pointer hover:bg-surface-overlay hover:ring-2 hover:ring-amber-300/80`
                      : "opacity-90",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <PieceGlyph piece={piece} size="sm" decorative />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

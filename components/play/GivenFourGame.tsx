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
  const [hoverPiece, setHoverPiece] = useState<number | null>(null);
  const [focusPiece, setFocusPiece] = useState<number | null>(null);
  const [pendingGive, setPendingGive] = useState<number | null>(null);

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
      if (move.type === "give") setPendingGive(null);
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
    setHoverPiece(null);
    setFocusPiece(null);
    setPendingGive(null);
    setStarted(true);
  }

  useSfxOnChange(state.ply, (ply, prev) => {
    if (typeof prev === "number" && ply > prev) playSfx("wood-place");
  });
  useSfxOnChange(state.holding, (holding, prev) => {
    if (holding !== null && prev === null) playSfx("card-pick");
  });

  function onCell(index: number) {
    if (state.result || !humanTurn || state.phase !== "place") return;
    applyMove(state, { type: "place", index });
  }

  function onPoolPiece(piece: number) {
    if (
      state.result ||
      !humanTurn ||
      state.phase !== "give" ||
      pendingGive !== null
    ) {
      return;
    }
    playSfx("select");
    setPendingGive(piece);
    const snapshot = state;
    window.setTimeout(() => {
      applyMove(snapshot, { type: "give", piece });
    }, 160);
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
    phase === "place"
      ? givenFourMoves(state).map((m) => (m.type === "place" ? m.index : -1))
      : []
  );

  const inspected =
    hoverPiece ??
    focusPiece ??
    pendingGive ??
    (phase === "place" ? holding : null);
  const traitHint =
    inspected !== null ? shortTraitChips(inspected).join("・") : "\u00a0";

  return (
    <div className={`${PLAY_STACK_CLASS} mx-auto max-w-lg`}>
      <style>{GIVEN_FOUR_FX_CSS}</style>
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

      {/* 常時：いま置く駒の台座（TurnBanner直下） */}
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

      {/* 木製の盤 */}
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

      {/* 決着の共通性質（固定高） */}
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

      {/* 木のトレー：残りの駒 */}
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
              const canGive = phase === "give" && humanTurn && !result;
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

        {/* 性質ヒント（固定高・盤がずれない） */}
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

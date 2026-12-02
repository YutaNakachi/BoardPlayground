"use client";

import { useCallback, useMemo, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { LocalCpuHumanSeatPicker } from "@/components/play/shared/LocalCpuHumanSeatPicker";
import { PlayModeLocalMatchTabs, type LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { PlaySetupCard, PlaySetupSection, setupPillClass } from "@/components/play/shared/PlaySetupCard";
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
  BrandubhFxLayer,
  isBrandubhFxTarget,
  useBrandubhFx,
} from "@/components/play/brandubh/BrandubhFx";
import { useCpuTurnScheduler, useLocalCpuMatch, useStateRef } from "@/hooks/useLocalCpuMatch";
import { chooseMove } from "@/lib/play/brandubh/ai";
import { LIMIT, SIZE, THRONE, applyBrandubhMove, brandubhMoves, initialBrandubh, isEscape, type Move } from "@/lib/play/brandubh";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";

const LABELS = ["攻め側", "守り側"];
const REASONS = {
  escape: "王が四隅の脱出マスに到達しました。",
  "king-captured": "王が捕獲されました。",
  blocked: "次の手番で動かせる駒がありません。",
  limit: "200手に達しました。",
};

export function BrandubhGame() {
  const { playMode, recordLocalPlay, setPlayMode } = usePlayPage();
  const [{ state, lastMove }, setPosition] = useState(() => ({
    state: initialBrandubh(),
    lastMove: null as Move | null,
  }));
  const [started, setStarted] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [setupKind, setSetupKind] = useState<LocalMatchSetupKind>("pvp");
  const { cpuDifficulty, setCpuDifficulty, cpuThinking, humanSeat, humanSeatPreference, setHumanSeatPreference, humanTurn, isCpuMatch, prepareLocalStart } = useLocalCpuMatch({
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
  const applyMove = useCallback((snapshot: typeof state, move: Move) => {
    setPosition((position) => {
      if (position.state !== snapshot) return position;
      const next = applyBrandubhMove(snapshot, move);
      return next === snapshot ? position : { state: next, lastMove: move };
    });
  }, []);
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
    setPosition({ state: initialBrandubh(), lastMove: null });
    setSelected(null);
    setStarted(true);
  }

  const { fx, finale } = useBrandubhFx(state);
  // 駒を滑らせて置く音・挟み取り。王が脱出したらきらめき
  const sfxCells = useMemo(
    () => state.board.map((p) => (p ? `${p.player}${p.king ? "k" : ""}` : null)),
    [state.board]
  );
  usePieceMoveSfx(sfxCells, {
    place: "wood-place",
    slide: "slide",
    landDelayMs: fx?.slideMs ?? 0,
    captureStepMs: 120,
  });
  useSfxOnChange(state.result?.reason ?? null, (reason) => {
    if (reason === "escape") playSfx("sparkle", { delayMs: fx?.slideMs ?? 0 });
  });

  const targets = new Set(
    selected === null ? [] : brandubhMoves(state, selected).map(({ to }) => to)
  );

  function selectCell(index: number) {
    if (state.result || !humanTurn) return;
    if (selected !== null && targets.has(index)) {
      applyMove(state, { from: selected, to: index });
      setSelected(null);
    } else if (state.board[index]?.player === state.current) {
      setSelected(selected === index ? null : index);
    }
  }

  if (!started) {
    return (
      <PlaySetupCard title="タフル" description="王を四隅へ逃がす守り側と、王の捕獲を狙う攻め側に分かれて遊ぶ伝統ゲーム。">
        <PlayModeLocalMatchTabs kind={setupKind} onKindChange={setSetupKind} cpuSupported />
        {setupKind === "cpu" && (
          <>
            <PlaySetupSection label="CPUの強さ">
              <div className="flex justify-center gap-2">
                {([["easy", "弱"], ["normal", "普通"]] as const).map(([value, label]) => (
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
              labels={{ first: "攻め側（先手）", second: "守り側（後手）" }}
            />
          </>
        )}
        <button className="btn-primary btn-lg" type="button" onClick={startGame}>ゲーム開始</button>
      </PlaySetupCard>
    );
  }

  const { current, result } = state;
  const playerLabel = (player: 0 | 1) =>
    isCpuMatch ? `${player === humanSeat ? "あなた" : "CPU"}（${LABELS[player]}）` : LABELS[player];
  return (
    <div className="mx-auto max-w-lg space-y-3">
      {result ? (
        <ResultPanel
          variant="inline"
          winners={result.winner === null ? [] : [result.winner]}
          winnersLabel={result.winner === null ? undefined : playerLabel(result.winner)}
          draw={result.winner === null}
          details={<p className="text-fg-muted">{REASONS[result.reason]}</p>}
          onReplay={startGame}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={current}
          playerLabel={playerLabel(current)}
          stats={`${state.ply}/${LIMIT}手`}
          action={cpuThinking ? "思考中…" : selected === null ? "駒を選択" : "移動先を選択"}
        />
      )}
      <p className="text-sm text-fg-muted">攻め側：攻　守り側：王・守　◇：脱出マス　◆：玉座</p>
      <div data-board className={boardFrameClass("wood", "w-full p-1.5 sm:p-2.5")}>
        <div className="overflow-x-auto p-1" role="group" aria-label="盤面">
          <div className="relative grid min-w-[308px] grid-cols-7 rounded-sm bg-board-line/80 ring-1 ring-board-ink/70">
            {state.board.map((piece, index) => {
              const target = targets.has(index);
              const row = Math.floor(index / SIZE);
              const col = index % SIZE;
              const escape = isEscape(index);
              const throne = index === THRONE;
              const isSelected = selected === index;
              const justMoved = lastMove?.to === index;
              const animating = isBrandubhFxTarget(fx, index);
              const isLast = justMoved || lastMove?.from === index;
              const highlight = isSelected ? SELECTED_RING_CLASS : target ? LEGAL_CELL_RING_CLASS : isLast ? LAST_MOVE_RING_CLASS : "";
              const tile = escape || throne
                ? "from-board-wood-light to-board-wood"
                : (row + col) % 2 === 0 ? "from-board-maple to-board-maple-dark" : "from-board-kaya to-board-kaya-dark";
              const landmark = escape ? "脱出マス" : throne ? "玉座" : "";
              const label = piece ? `${LABELS[piece.player]}の${piece.king ? "王" : "兵"}` : landmark || "空き";
              return (
                <button
                  key={index}
                  type="button"
                  disabled={result !== null || !humanTurn}
                  aria-pressed={isSelected}
                  aria-label={`${row + 1}行${col + 1}列、${label}${piece && landmark ? `、${landmark}` : ""}${target ? "、移動先" : ""}${isLast ? "、直前の一手" : ""}`}
                  onClick={() => selectCell(index)}
                  className={`relative grid aspect-square min-h-11 min-w-11 place-items-center border-b border-r border-board-line/70 bg-gradient-to-br ${tile} ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${highlight}`}
                >
                  {(escape || throne) && (
                    <span aria-hidden className={`pointer-events-none absolute rounded-sm ${escape ? "size-[46%] rotate-45 border-2 border-board-kaya" : "size-[62%] rotate-45 border border-board-kaya bg-board-maple/80"}`} />
                  )}
                  {piece ? (
                    <span aria-hidden className={`pointer-events-none relative grid size-[74%] place-items-center rounded-full border bg-gradient-to-br font-bold leading-none shadow-md ${justMoved && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""} ${
                      piece.king
                        ? "z-[1] border-board-wood-dark from-board-kaya-hi to-board-maple-dark font-serif text-xl text-board-ink ring-2 ring-inset ring-board-wood sm:text-2xl"
                        : piece.player === 0
                          ? "border-board-ink from-board-wood to-board-ink text-sm text-board-kaya"
                          : "border-board-wood-light from-board-kaya-hi to-board-kaya-dark text-sm text-board-ink"
                    }`}>
                      {piece.king ? "王" : piece.player === 0 ? "攻" : "守"}
                    </span>
                  ) : target ? (
                    <span aria-hidden className={`relative ${LEGAL_DOT_CLASS} size-[20%]`} />
                  ) : null}
                </button>
              );
            })}
            <BrandubhFxLayer fx={fx} finale={finale} />
          </div>
        </div>
      </div>
    </div>
  );
}

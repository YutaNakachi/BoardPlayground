"use client";

import { useCallback, useState } from "react";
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
  HasamiShogiFxLayer,
  isHasamiFxTarget,
  useHasamiShogiFx,
} from "@/components/play/hasami-shogi/HasamiShogiFx";
import { useCpuTurnScheduler, useLocalCpuMatch, useStateRef } from "@/hooks/useLocalCpuMatch";
import { chooseMove } from "@/lib/play/hasami-shogi/ai";
import { LIMIT, SIZE, applyHasamiShogiMove, hasamiShogiMoves, initialHasamiShogi, type Move } from "@/lib/play/hasami-shogi";
import { usePieceMoveSfx } from "@/hooks/useSfx";

const PIECE_SHAPE = "[clip-path:polygon(50%_0,84%_14%,100%_100%,0_100%,16%_14%)]";

const LABELS = ["先手", "後手"];
const REASONS = {
  "capture-lead": "取った駒の差が5枚以上になりました。",
  blocked: "次の手番で動かせる駒がありません。",
  limit: "300手に達した時点の、取った駒の枚数で決着しました。",
};

export function HasamiShogiGame() {
  const { playMode, recordLocalPlay, setPlayMode } = usePlayPage();
  const [{ state, lastMove }, setPosition] = useState(() => ({
    state: initialHasamiShogi(),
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
      const next = applyHasamiShogiMove(snapshot, move);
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
    setPosition({ state: initialHasamiShogi(), lastMove: null });
    setSelected(null);
    setStarted(true);
  }

  const { fx, finale } = useHasamiShogiFx(state.board, state.result?.winner ?? null);
  // 駒を滑らせて「パチッ」。挟んだ駒を取る音
  usePieceMoveSfx(state.board, {
    place: "wood-place",
    slide: "slide",
    landDelayMs: fx?.slideMs ?? 0,
    captureStepMs: 130,
  });

  const targets = new Set(
    selected === null ? [] : hasamiShogiMoves(state, selected).map(({ to }) => to)
  );

  function selectCell(index: number) {
    if (state.result || !humanTurn) return;
    if (selected !== null && targets.has(index)) {
      applyMove(state, { from: selected, to: index });
      setSelected(null);
    } else if (state.board[index] === state.current) {
      setSelected(selected === index ? null : index);
    }
  }

  if (!started) {
    return (
      <PlaySetupCard title="はさみ将棋" description="駒を縦横に滑らせ、相手の列を両端からはさむ2人用の伝統ゲーム。">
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
            <LocalCpuHumanSeatPicker humanSeat={humanSeatPreference} onHumanSeatChange={setHumanSeatPreference} />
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
          stats={`${state.ply}/${LIMIT}手・取り ${state.captured[0]}対${state.captured[1]}`}
          action={cpuThinking ? "思考中…" : selected === null ? "駒を選択" : "移動先を選択"}
        />
      )}
      <p className="text-sm text-fg-muted">先手：歩　後手：と</p>
      <div data-board className={boardFrameClass("wood", "w-full p-1.5 sm:p-2.5")}>
        <div className="overflow-x-auto p-1" role="group" aria-label="盤面">
          <div className="relative grid min-w-[396px] grid-cols-9 rounded-sm bg-board-line/80 ring-1 ring-board-ink/70">
            {state.board.map((piece, index) => {
              const target = targets.has(index);
              const row = Math.floor(index / SIZE);
              const col = index % SIZE;
              const isSelected = selected === index;
              const justMoved = lastMove?.to === index;
              const animating = isHasamiFxTarget(fx, index);
              const isLast = justMoved || lastMove?.from === index;
              const highlight = isSelected ? SELECTED_RING_CLASS : target ? LEGAL_CELL_RING_CLASS : isLast ? LAST_MOVE_RING_CLASS : "";
              const label = piece === null ? "空き" : `${LABELS[piece]}の${piece === 0 ? "歩" : "と"}`;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={result !== null || !humanTurn}
                  aria-pressed={isSelected}
                  aria-label={`${row + 1}行${col + 1}列、${label}${target ? "、移動先" : ""}${isLast ? "、直前の一手" : ""}`}
                  onClick={() => selectCell(index)}
                  className={`relative grid aspect-square min-h-11 min-w-11 place-items-center border-b border-r border-board-line/70 bg-gradient-to-br from-board-kaya to-board-kaya-dark ${CELL_HOVER_CLASS} ${CELL_FOCUS_CLASS} ${highlight} ${target ? "hover:from-board-kaya-hi hover:to-board-kaya-hi-dark" : ""}`}
                >
                  {piece !== null ? (
                    <span aria-hidden className={`pointer-events-none relative h-[78%] w-[72%] drop-shadow-sm ${justMoved && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""}`}>
                      <span className={`absolute inset-0 grid place-items-center bg-board-line ${PIECE_SHAPE} ${piece === 1 ? "rotate-180" : ""}`}>
                        <span className={`absolute inset-px bg-gradient-to-br from-board-kaya-hi to-board-kaya-hi-dark ${PIECE_SHAPE}`} />
                        <span className="relative translate-y-[12%] font-serif text-base font-bold leading-none text-board-ink sm:text-xl">
                          {piece === 0 ? "歩" : "と"}
                        </span>
                      </span>
                    </span>
                  ) : target ? (
                    <span aria-hidden className={`${LEGAL_DOT_CLASS} size-[20%]`} />
                  ) : null}
                </button>
              );
            })}
            <HasamiShogiFxLayer fx={fx} finale={finale} />
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-fg-muted min-[450px]:hidden">盤面は横にスクロールできます。</p>
    </div>
  );
}

"use client";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useMemo, useState } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";
import {
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import {
  initialMahjongSolitaire,
  mahjongFreeTiles,
  mahjongStuck,
  mahjongWon,
  removeMahjongPair,
  type MahjongState,
  type MahjongTile,
} from "@/lib/play/mahjong-solitaire";
import { playSfx } from "@/hooks/useSfx";

type Phase = "idle" | "playing" | "game-over";

/**
 * 盤の座標系（牌の幅 = 1）。列は 1〜7、行は 0〜3、層は 0〜2。
 * 上の層ほど左上へずらして、積み重なりが見えるようにする。
 */
const TILE_W = 1;
const TILE_H = 1.3;
const LAYER_SHIFT = 0.2;
const PAD = 0.45;
const BOARD_W = 7 * TILE_W + PAD * 2;
const BOARD_H = 4 * TILE_H + PAD * 2;

function tileStyle(tile: MahjongTile) {
  const x = (tile.col - 1) * TILE_W + PAD - tile.layer * LAYER_SHIFT;
  const y = tile.row * TILE_H + PAD - tile.layer * LAYER_SHIFT;
  return {
    left: `${(x / BOARD_W) * 100}%`,
    top: `${(y / BOARD_H) * 100}%`,
    width: `${(TILE_W / BOARD_W) * 100}%`,
    height: `${(TILE_H / BOARD_H) * 100}%`,
    zIndex: tile.layer * 100 + tile.row * 10 + tile.col,
  };
}

/** 上の段ほど影を濃く・長くして、浮いて見えるようにする */
const LAYER_SHADOW = [
  "shadow-[2px_3px_4px_rgba(0,0,0,0.45)]",
  "shadow-[4px_6px_8px_rgba(0,0,0,0.6)]",
  "shadow-[6px_9px_12px_rgba(0,0,0,0.7)]",
];

/** 牌の種類（竹・丸・字）ごとの色。同じ種類を見つけやすくする */
const SUIT_STYLE: Record<string, string> = {
  竹: "text-emerald-700",
  丸: "text-sky-700",
  字: "text-rose-700",
};

function TileFace({ type }: { type: string }) {
  const suit = type.slice(0, 1);
  const num = type.slice(1);
  return (
    <span className={`flex flex-col items-center leading-none ${SUIT_STYLE[suit] ?? "text-stone-900"}`}>
      <span className="font-display text-lg font-extrabold sm:text-2xl">{num}</span>
      <span className="mt-0.5 text-[10px] font-bold sm:text-xs">{suit}</span>
    </span>
  );
}

export function MahjongSolitaireGame() {
  const { recordLocalPlay } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("idle");
  const [state, setState] = useState<MahjongState>(initialMahjongSolitaire);
  const [selected, setSelected] = useState<string | null>(null);

  const startGame = useCallback(() => {
    recordLocalPlay();
    setState(initialMahjongSolitaire());
    setSelected(null);
    setPhase("playing");
  }, [recordLocalPlay]);

  const removed = useMemo(() => new Set(state.removed), [state.removed]);
  const freeTiles = useMemo(() => mahjongFreeTiles(state), [state]);
  const freeIds = useMemo(() => new Set(freeTiles.map((t) => t.id)), [freeTiles]);
  const availablePairs = useMemo(() => {
    const byType = new Map<string, number>();
    for (const t of freeTiles) byType.set(t.type, (byType.get(t.type) ?? 0) + 1);
    let pairs = 0;
    for (const n of byType.values()) pairs += Math.floor(n / 2);
    return pairs;
  }, [freeTiles]);

  const onTile = useCallback(
    (id: string) => {
      if (phase !== "playing" || removed.has(id) || !freeIds.has(id)) return;
      if (!selected) {
        playSfx("select", { volume: 0.6 });
        setSelected(id);
        return;
      }
      if (selected === id) {
        setSelected(null);
        return;
      }
      const next = removeMahjongPair(state, selected, id);
      if (!next) {
        playSfx("error", { volume: 0.5 });
        setSelected(id);
        return;
      }
      setState(next);
      setSelected(null);
      if (mahjongWon(next)) {
        playSfx("sparkle");
        setPhase("game-over");
      } else if (mahjongStuck(next)) {
        playSfx("error", { volume: 0.6 });
        setPhase("game-over");
      } else {
        playSfx("capture", { volume: 0.7 });
      }
    },
    [phase, removed, freeIds, selected, state]
  );

  const backToSetup = useCallback(() => setPhase("idle"), []);
  usePlaySetupNavigation(phase === "idle", backToSetup);

  if (phase === "idle") {
    return (
      <PlaySetupCard
        title="麻雀ソリティア"
        description="積まれた牌から、同じ種類の「自由な牌」を2枚ずつ取り除きます。すべて取り除けばクリア。配牌は必ず全部取り除ける並びになっています。"
      >
        <button type="button" onClick={startGame} className="btn-game">
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  const isGameOver = phase === "game-over";
  const won = isGameOver && mahjongWon(state);
  const pairsLeft = (state.tiles.length - state.removed.length) / 2;

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && (
        <ResultPanel
          variant="inline"
          solo
          winners={won ? [0] : []}
          onReplay={startGame}
          details={
            <p className="text-fg-muted">
              {won
                ? "すべての牌を取り除きました。"
                : `取れるペアがなくなりました（残り${pairsLeft}ペア）。取る順番を変えれば全部取り除けます。`}
            </p>
          }
        />
      )}

      <p className="text-center text-sm text-fg-muted">
        残り <span className="tabular-nums">{pairsLeft}</span>ペア · 取れるペア{" "}
        <span className="tabular-nums">{availablePairs}</span>組
      </p>

      <div data-board className={boardFrameClass("wood", "w-full max-w-xl p-2 sm:p-4")}>
        <div className="relative w-full" style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }}>
          {state.tiles.map((tile) => {
            if (removed.has(tile.id)) return null;
            const free = freeIds.has(tile.id);
            const isSel = selected === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                disabled={!free || isGameOver}
                onClick={() => onTile(tile.id)}
                aria-label={`${tile.type}${free ? "" : "（選べません）"}`}
                aria-pressed={isSel}
                style={tileStyle(tile)}
                className="absolute p-px focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-white"
              >
                <span
                  className={`flex h-full w-full items-center justify-center rounded-md border-b-4 border-r-4 border-amber-900/70 bg-gradient-to-br from-amber-50 to-amber-100 ${LAYER_SHADOW[tile.layer] ?? LAYER_SHADOW[0]} transition motion-reduce:transition-none ${
                    isSel
                      ? "-translate-y-0.5 ring-2 ring-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.7)]"
                      : free
                        ? "ring-1 ring-black/20 hover:brightness-105"
                        : "brightness-[0.72] saturate-50"
                  }`}
                >
                  <TileFace type={tile.type} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-center text-xs text-fg-subtle">
        明るい牌が選べる牌です。同じ種類の2枚を続けてタップすると取り除きます。
      </p>
    </div>
  );
}

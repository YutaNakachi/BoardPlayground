"use client";

import { useEnglish } from "@/hooks/useEnglish";

import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { PlaySetupCard } from "@/components/play/shared/PlaySetupCard";
import {
  BOARD_ACTIONS_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import {
  SoloHud,
  formatElapsed,
  useElapsedSeconds,
} from "@/components/play/shared/SoloHud";
import { MahjongTileArt, mahjongTileName } from "@/components/play/MahjongTileArt";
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
const TILE_H = 1.34;
const LAYER_SHIFT = 0.2;
const PAD = 0.45;
const BOARD_W = 7 * TILE_W + PAD * 2;
const BOARD_H = 4 * TILE_H + PAD * 2;
const FADE_MS = 320;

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
  "shadow-[2px_3px_4px_rgba(0,0,0,0.5)]",
  "shadow-[4px_6px_8px_rgba(0,0,0,0.6)]",
  "shadow-[6px_9px_12px_rgba(0,0,0,0.7)]",
];

export function MahjongSolitaireGame() {
  const en = useEnglish();
  const { recordLocalPlay } = usePlayPage();
  const [phase, setPhase] = useState<Phase>("idle");
  const [state, setState] = useState<MahjongState>(initialMahjongSolitaire);
  const [selected, setSelected] = useState<string | null>(null);
  const [fading, setFading] = useState<string[]>([]);
  const [round, setRound] = useState(0);
  const elapsed = useElapsedSeconds(phase === "playing", round);

  const startGame = useCallback(() => {
    recordLocalPlay();
    setState(initialMahjongSolitaire());
    setSelected(null);
    setFading([]);
    setRound((r) => r + 1);
    setPhase("playing");
  }, [recordLocalPlay]);

  useEffect(() => {
    if (!fading.length) return;
    const id = window.setTimeout(() => setFading([]), FADE_MS);
    return () => window.clearTimeout(id);
  }, [fading]);

  const removed = useMemo(() => new Set(state.removed), [state.removed]);
  const fadingSet = useMemo(() => new Set(fading), [fading]);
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
      setFading([selected, id]);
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
        title={en ? "Mahjong Solitaire" : "麻雀ソリティア"}
        description={en ? "Match two free tiles at a time to clear the board. Every deal has a solution." : "同じ絵柄の牌を2枚ずつ取り除きます。上に牌がなく、左右のどちらかが空いている牌を選べます。すべて取り除けばクリアです。必ず解ける並びで始まります。"}
      >
        <button type="button" onClick={startGame} className="btn-game">
          {en ? "Start game" : "ゲーム開始"}
        </button>
      </PlaySetupCard>
    );
  }

  const isGameOver = phase === "game-over";
  const won = isGameOver && mahjongWon(state);
  const pairsLeft = (state.tiles.length - state.removed.length) / 2;
  const selectedTile = selected ? state.tiles.find((t) => t.id === selected) : null;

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
                ? (en ? `Cleared every tile in ${formatElapsed(elapsed)}.` : `${formatElapsed(elapsed)}ですべての牌を取り除きました。`)
                : (en ? `No more matches (${pairsLeft} pairs left). Try a different order.` : `取れるペアがなくなりました（残り${pairsLeft}ペア）。取る順番を変えれば全部取り除けます。`)}
            </p>
          }
        />
      )}

      <SoloHud
        stats={[
          { label: en ? "Time" : "時間", value: formatElapsed(elapsed) },
          { label: (en ? "Pairs left" : "残り"), value: (en ? String(pairsLeft) : `${pairsLeft}ペア`) },
          { label: (en ? "Available" : "取れる"), value: (en ? String(availablePairs) : `${availablePairs}組`) },
        ]}
        notice={selectedTile ? (en ? `Match the ${mahjongTileName(selectedTile.type, true)} tile.` : `「${mahjongTileName(selectedTile.type)}」と同じ牌を選んでください`) : undefined}
      />

      <div data-board className={boardFrameClass("night", "w-full max-w-xl p-2 sm:p-4")}>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(ellipse_at_50%_40%,rgba(255,255,255,0.12),transparent_65%)]"
        />
        <div className="relative w-full" style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }}>
          {state.tiles.map((tile) => {
            const isFading = fadingSet.has(tile.id);
            if (removed.has(tile.id) && !isFading) return null;
            const free = freeIds.has(tile.id);
            const isSel = selected === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                disabled={!free || isGameOver || isFading}
                onClick={() => onTile(tile.id)}
                aria-label={(en ? `${mahjongTileName(tile.type, true)}${free ? "" : ", blocked"}` : `${mahjongTileName(tile.type)}${free ? "" : "（選べません）"}`)}
                aria-pressed={isSel}
                style={tileStyle(tile)}
                className={`absolute p-px focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-white ${
                  isFading ? "pointer-events-none animate-tile-out motion-reduce:animate-none" : ""
                }`}
              >
                <span
                  className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-[14%/11%] border-b-[5px] border-r-[4px] border-emerald-700 bg-gradient-to-br from-white via-amber-50 to-amber-100 p-[8%] transition-[transform,filter] duration-150 motion-reduce:transition-none ${
                    LAYER_SHADOW[tile.layer] ?? LAYER_SHADOW[0]
                  } ${
                    isSel
                      ? "-translate-y-1 ring-2 ring-amber-300 brightness-110"
                      : free
                        ? "ring-1 ring-black/25 hover:-translate-y-0.5 hover:brightness-105"
                        : "ring-1 ring-black/25"
                  }`}
                >
                  <MahjongTileArt type={tile.type} />
                  {!free && !isFading && (
                    <span aria-hidden className="absolute inset-0 bg-indigo-950/35" />
                  )}
                  {isSel && (
                    <span aria-hidden className="absolute inset-0 bg-amber-300/20" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={BOARD_ACTIONS_CLASS}>
        <button type="button" onClick={startGame} className="btn-secondary btn-md min-h-11">
          {en ? "New deal" : "配り直す"}
        </button>
      </div>
      <p className="text-center text-xs text-fg-subtle">
        {en ? "Tap two matching tiles to remove them. Dimmed tiles are blocked." : "明るく表示された牌を選べます。同じ絵柄の2枚を続けてタップすると取り除きます。"}
      </p>
    </div>
  );
}

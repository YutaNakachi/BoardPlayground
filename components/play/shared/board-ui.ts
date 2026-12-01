/**
 * プレイ画面の盤面まわりで共通に使う見た目（クラス名）。
 * ゲームロジックには触れない。色はゲームごとの盤テーマ（tone）で切り替える。
 */

export type BoardTone = "wood" | "felt" | "slate" | "space" | "night";

const TONE_CLASS: Record<BoardTone, string> = {
  /** 木目調（五目・将棋系・モリス・マンカラ） */
  wood: "bg-gradient-to-br from-board-wood-light via-board-wood to-board-wood-dark",
  /** ラシャ（リバーシ） */
  felt: "bg-gradient-to-br from-emerald-800 via-emerald-900 to-emerald-950",
  /** 中立のダーク盤（三目・ドット・ニムなど） */
  slate: "bg-gradient-to-br from-surface-overlay via-surface-raised to-surface-base",
  /** 宇宙・SF 系 */
  space: "bg-gradient-to-br from-indigo-950 via-surface-base to-black",
  /** 夜色（重力四目など） */
  night: "bg-gradient-to-b from-indigo-700 via-indigo-800 to-indigo-950",
};

/** 盤の外枠（角丸・縁取り・落ち影・上辺のハイライト） */
export const BOARD_FRAME_BASE_CLASS =
  "relative mx-auto rounded-2xl ring-1 ring-surface-border/70 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.10)]";

export function boardFrameClass(tone: BoardTone, extra = ""): string {
  return `${BOARD_FRAME_BASE_CLASS} ${TONE_CLASS[tone]} ${extra}`.trim();
}

/** 盤上のマス（button）のキーボードフォーカス。盤の色に負けない白リング */
export const CELL_FOCUS_CLASS =
  "focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/60";

/** 押せるマスのホバー（transition 込み） */
export const CELL_HOVER_CLASS =
  "transition-[background-color,box-shadow,transform] duration-150 motion-reduce:transition-none";

/** 合法手のヒント点（暗い盤・明るい盤どちらでも見える白＋黒縁） */
export const LEGAL_DOT_CLASS =
  "pointer-events-none block rounded-full bg-white/80 shadow-[0_0_0_2px_rgba(0,0,0,0.35)]";

/** 合法手のヒント枠（マス全体を囲う） */
export const LEGAL_CELL_RING_CLASS =
  "ring-2 ring-inset ring-lime-300/80";

/** 選択中のマス・駒 */
export const SELECTED_RING_CLASS =
  "ring-2 ring-inset ring-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.55)]";

/** 直前の一手（マスの内側に細い枠＋小さな点を置く） */
export const LAST_MOVE_RING_CLASS =
  "ring-2 ring-inset ring-amber-200/80";

/** 置いた駒のポップイン（動きを減らす設定では止める） */
export const PIECE_IN_CLASS = "animate-piece-in motion-reduce:animate-none";

/** 駒の移動・色替え（transform / 背景）を滑らかに */
export const PIECE_TRANSITION_CLASS =
  "transition-[transform,background-color,box-shadow] duration-200 ease-out motion-reduce:transition-none";

/** 盤下アクション行（出し入れで盤がずれないよう、盤の下に置く） */
export const BOARD_ACTIONS_CLASS =
  "flex min-h-11 flex-wrap items-center justify-center gap-2";

/** プレイ画面の縦の並び（ResultPanel → TurnBanner → 盤 → 盤下） */
export const PLAY_STACK_CLASS = "space-y-4 sm:space-y-5";

/** ダーク背景向けチップ（コントラスト確保） */
export const META_CHIP_CLASS =
  "rounded-md bg-surface-overlay px-2 py-0.5 text-xs text-fg/85 ring-1 ring-surface-border";

export const TAG_CHIP_CLASS = META_CHIP_CLASS;

/**
 * 選択式のピル・チップ（絞り込みチップ・準備画面の選択肢）で共通の見た目。
 * 選択中は accent-strong の塗り + 白文字（4.5:1 以上）。
 */
export const SELECTABLE_SELECTED_CLASS =
  "bg-accent-strong font-medium text-white ring-1 ring-accent/60 hover:bg-accent-strong-hover";

export const SELECTABLE_IDLE_CLASS =
  "bg-surface-overlay text-fg/85 ring-1 ring-surface-border hover:text-fg hover:ring-accent/40";

export const SELECTABLE_DISABLED_CLASS =
  "cursor-not-allowed bg-surface-overlay/50 text-fg-subtle opacity-60 ring-1 ring-surface-border";

export function selectableClass(active: boolean): string {
  return active ? SELECTABLE_SELECTED_CLASS : SELECTABLE_IDLE_CLASS;
}

import type { PieceId, TraitKey } from "../given-four";
import { pieceTraits } from "../given-four";

export const TRAIT_VALUE_LABEL: Record<TraitKey, readonly [string, string]> = {
  shade: ["明るい", "暗い"],
  height: ["高い", "低い"],
  shape: ["丸", "角"],
  top: ["穴あり", "穴なし"],
};

export const TRAIT_NAME_LABEL: Record<TraitKey, string> = {
  shade: "色",
  height: "高さ",
  shape: "形",
  top: "上面",
};

export function traitValueLabel(key: TraitKey, value: 0 | 1): string {
  return TRAIT_VALUE_LABEL[key][value];
}

/** 勝利時などに出す「共有している性質」の表示（例：高い・穴あり） */
export function sharedTraitLabels(
  piece: PieceId,
  shared: readonly TraitKey[]
): string[] {
  const traits = pieceTraits(piece);
  return shared.map((key) => traitValueLabel(key, traits[key]));
}

export function pieceAriaLabel(id: PieceId): string {
  const t = pieceTraits(id);
  return [
    traitValueLabel("shade", t.shade),
    traitValueLabel("height", t.height),
    traitValueLabel("shape", t.shape),
    traitValueLabel("top", t.top),
  ].join("・");
}

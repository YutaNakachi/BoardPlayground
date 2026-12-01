/**
 * 効果音の一覧（型付きカタログ）。
 * 音はすべて Web Audio API で合成する（音声ファイル・外部素材なし）。合成の中身は `synth.ts`。
 */
export const SFX_IDS = [
  /** 軽いタップ（ボタン・選択） */
  "tap",
  /** 駒・カードを選んだとき */
  "select",
  /** 石を置く（ガラス質のカチッ） */
  "stone-place",
  /** 木の駒を置く（将棋の「パチッ」） */
  "wood-place",
  /** 石が裏返る（リバーシ） */
  "flip",
  /** 駒が滑って動く */
  "slide",
  /** 駒を取る */
  "capture",
  /** 崩れる（ブロック・駒が消える） */
  "crumble",
  /** 砕ける（ガラス・ホログラム） */
  "shatter",
  /** 線を引く */
  "line-draw",
  /** 箱が完成する */
  "box-complete",
  /** サイコロを振る */
  "dice-roll",
  /** サイコロが止まる */
  "dice-land",
  /** 種をまく（マンカラ） */
  "seed-drop",
  /** コインを落とす */
  "coin-drop",
  /** 水がはねる */
  "splash",
  /** カードを手に取る */
  "card-pick",
  /** カードをめくる */
  "card-flip",
  /** 結果が明かされる */
  "reveal",
  /** レーザー・ホログラムの攻撃 */
  "zap",
  /** 砲撃 */
  "cannon",
  /** 爆発 */
  "explosion",
  /** 脱出・きらめき */
  "sparkle",
  /** 置けない・反則 */
  "error",
  /** 自分の手番になった（オンライン） */
  "turn-chime",
  /** 勝ち */
  "win",
  /** 負け */
  "lose",
  /** 引き分け */
  "draw",
  /** 対局終了（ローカル対戦・どちらの視点でもない） */
  "finish",
] as const;

export type SfxId = (typeof SFX_IDS)[number];

export function isSfxId(value: unknown): value is SfxId {
  return typeof value === "string" && (SFX_IDS as readonly string[]).includes(value);
}

export type SfxOutcome = "win" | "lose" | "draw" | "finish";

/**
 * 終局の効果音を、ローカルプレイヤーの視点で決める（純粋関数）。
 * - 引き分け → draw
 * - 1人用（solo）→ win
 * - 視点の席（CPU 対戦の人間・オンラインの自分）がある → 勝者に含まれれば win、なければ lose
 * - それ以外（ローカル対戦）→ finish（中立のファンファーレ）
 */
export function resolveOutcomeSfx(input: {
  winners: readonly number[];
  draw?: boolean;
  solo?: boolean;
  perspectiveSeat?: number | null;
}): SfxOutcome {
  if (input.solo) return "win";
  if (input.draw || input.winners.length > 1) return "draw";
  const seat = input.perspectiveSeat;
  if (seat !== undefined && seat !== null && seat >= 0) {
    if (input.winners.length === 0) return "finish";
    return input.winners.includes(seat) ? "win" : "lose";
  }
  return "finish";
}

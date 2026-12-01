import type { CardKind } from "@/lib/play/king-and-spy/types";

/**
 * キング＆スパイの演出用 CSS とヘルパー。
 * 演出は「すでに公開された情報」にだけ付ける（裏向きのカードの中身・相手の手札には触れない）。
 */

/** 公開されたカードの勝ち負け（市民同士は引き分け） */
export function revealOutcome(
  a: CardKind,
  b: CardKind
): ["win" | "lose" | "tie", "win" | "lose" | "tie"] {
  if (a === b) return ["tie", "tie"];
  const beats: Record<CardKind, CardKind> = {
    king: "citizen",
    citizen: "spy",
    spy: "king",
  };
  if (beats[a] === b) return ["win", "lose"];
  if (beats[b] === a) return ["lose", "win"];
  return ["tie", "tie"];
}

/** めくり終わってから勝敗の光を出すまで（カードの回転 700ms に合わせる） */
export const RESULT_DELAY_MS = 720;

export const KING_AND_SPY_FX_CSS = `
@keyframes ks-drop {
  0% { opacity: 0; transform: translateY(-28px) rotate(-7deg) scale(1.1); }
  60% { opacity: 1; transform: translateY(3px) rotate(1deg) scale(0.98); }
  100% { opacity: 1; transform: translateY(0) rotate(0) scale(1); }
}
@keyframes ks-breathe {
  0%, 100% { filter: drop-shadow(0 0 0 rgba(129, 140, 248, 0)); transform: translateY(0); }
  50% { filter: drop-shadow(0 0 10px rgba(129, 140, 248, 0.55)); transform: translateY(-2px); }
}
@keyframes ks-charge {
  0% { transform: scale(1) rotate(0); filter: drop-shadow(0 0 0 rgba(165, 180, 252, 0)); }
  30% { transform: scale(1.03) rotate(-0.8deg); }
  45% { transform: scale(1.04) rotate(0.8deg); }
  60% { transform: scale(1.05) rotate(-0.6deg); }
  75% { transform: scale(1.06) rotate(0.5deg); }
  100% { transform: scale(1.06) rotate(0); filter: drop-shadow(0 0 14px rgba(165, 180, 252, 0.8)); }
}
@keyframes ks-flip-lift {
  0% { transform: scale(1.06) translateY(0); }
  45% { transform: scale(1.18) translateY(-10px); }
  100% { transform: scale(1) translateY(0); }
}
@keyframes ks-win {
  0% { transform: scale(1); filter: drop-shadow(0 0 0 rgba(251, 191, 36, 0)) brightness(1); }
  25% { transform: scale(1.1) translateY(-6px); filter: drop-shadow(0 0 22px rgba(251, 191, 36, 0.95)) brightness(1.25); }
  100% { transform: scale(1.06) translateY(-4px); filter: drop-shadow(0 0 14px rgba(251, 191, 36, 0.75)) brightness(1.08); }
}
@keyframes ks-lose {
  0% { transform: translateY(0) rotate(0); filter: grayscale(0) brightness(1); }
  15% { transform: translateX(-4px) rotate(-2deg); }
  30% { transform: translateX(3px) rotate(1.5deg); }
  100% { transform: translateY(6px) rotate(-3deg) scale(0.94); filter: grayscale(0.85) brightness(0.45); }
}
@keyframes ks-tie {
  0% { filter: drop-shadow(0 0 0 rgba(203, 213, 225, 0)); }
  35% { filter: drop-shadow(0 0 12px rgba(203, 213, 225, 0.7)); }
  100% { filter: drop-shadow(0 0 4px rgba(203, 213, 225, 0.35)); }
}
@keyframes ks-shine {
  0% { transform: translateX(-130%) skewX(-18deg); opacity: 0; }
  20% { opacity: 1; }
  100% { transform: translateX(230%) skewX(-18deg); opacity: 0; }
}
@keyframes ks-clash {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(0.2) rotate(0deg); }
  25% { opacity: 1; transform: translate(-50%, -50%) scale(1) rotate(20deg); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.7) rotate(45deg); }
}
@keyframes ks-spark {
  0% { opacity: 0; transform: translate(-50%, -50%) rotate(var(--ks-a)) translateY(0) scaleY(1); }
  12% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(var(--ks-a)) translateY(-46px) scaleY(0.3); }
}
@keyframes ks-fade-up {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes ks-pop {
  0% { transform: scale(1); color: inherit; }
  30% { transform: scale(1.45); color: #fde68a; text-shadow: 0 0 14px rgba(251, 191, 36, 0.9); }
  100% { transform: scale(1); }
}
@keyframes ks-float {
  0% { opacity: 0; transform: translateY(6px) scale(0.8); }
  20% { opacity: 1; transform: translateY(0) scale(1.1); }
  70% { opacity: 1; transform: translateY(-8px) scale(1); }
  100% { opacity: 0; transform: translateY(-16px) scale(1); }
}
@keyframes ks-box-flash {
  0% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0); }
  25% { box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.7), 0 0 22px rgba(251, 191, 36, 0.45); }
  100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0); }
}
@keyframes ks-champion {
  0%, 100% { box-shadow: 0 0 0 1px rgba(251, 191, 36, 0.55), 0 0 14px rgba(251, 191, 36, 0.25); }
  50% { box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.85), 0 0 26px rgba(251, 191, 36, 0.5); }
}
.ks-drop { animation: ks-drop 420ms cubic-bezier(0.2, 0.9, 0.3, 1.1) both; }
.ks-breathe { animation: ks-breathe 1.8s ease-in-out infinite; }
.ks-charge { animation: ks-charge 560ms ease-in both; }
.ks-flip { animation: ks-flip-lift 700ms cubic-bezier(0.4, 0, 0.3, 1) both; }
.ks-win { animation: ks-win 900ms cubic-bezier(0.2, 0.8, 0.3, 1) ${RESULT_DELAY_MS}ms both; }
.ks-lose { animation: ks-lose 700ms ease-out ${RESULT_DELAY_MS}ms both; }
.ks-tie { animation: ks-tie 900ms ease-out ${RESULT_DELAY_MS}ms both; }
.ks-shine { animation: ks-shine 900ms ease-out ${RESULT_DELAY_MS + 120}ms both; }
.ks-clash { animation: ks-clash 620ms ease-out ${RESULT_DELAY_MS - 40}ms both; }
.ks-spark { animation: ks-spark 560ms ease-out ${RESULT_DELAY_MS - 20}ms both; }
.ks-fade-up { animation: ks-fade-up 360ms ease-out ${RESULT_DELAY_MS}ms both; }
.ks-pop { display: inline-block; animation: ks-pop 620ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
.ks-float { animation: ks-float 1500ms ease-out both; }
.ks-box-flash { animation: ks-box-flash 1100ms ease-out both; }
.ks-champion { animation: ks-champion 1.8s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .ks-drop, .ks-breathe, .ks-charge, .ks-flip, .ks-shine, .ks-clash, .ks-spark,
  .ks-fade-up, .ks-pop, .ks-float, .ks-box-flash, .ks-champion {
    animation: none !important;
  }
  .ks-shine, .ks-clash, .ks-spark, .ks-float { display: none; }
  .ks-win, .ks-lose, .ks-tie { animation-duration: 1ms !important; animation-delay: 0ms !important; }
}
`;

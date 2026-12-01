/** めくり〜勝敗表示の遅延（CSS の flip に合わせる） */
export const LE_FLIP_MS = 650;
export const LE_RESULT_MS = 720;
export const LE_STAR_MS = 900;
/** 公開演出の合計（めくり＋勝敗＋星移動） */
export const LE_REVEAL_TOTAL_MS = LE_FLIP_MS + LE_RESULT_MS + LE_STAR_MS;

export const LIMITED_ELEMENT_FX_CSS = `
@keyframes le-drop {
  0% { opacity: 0; transform: translateY(-20px) scale(1.08); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes le-flip {
  0% { transform: rotateY(0deg); }
  49% { transform: rotateY(90deg); }
  51% { transform: rotateY(90deg); }
  100% { transform: rotateY(0deg); }
}
@keyframes le-win {
  0% { transform: scale(1); filter: brightness(1); }
  40% { transform: scale(1.08) translateY(-4px); filter: brightness(1.15); }
  100% { transform: scale(1.04); filter: brightness(1.05); }
}
@keyframes le-lose {
  0% { transform: scale(1); filter: grayscale(0) brightness(1); }
  100% { transform: scale(0.94) translateY(4px); filter: grayscale(0.7) brightness(0.55); }
}
@keyframes le-star-pop {
  0% { transform: scale(1); }
  35% { transform: scale(1.35); }
  100% { transform: scale(1); }
}
@keyframes le-star-fly {
  0% { opacity: 1; transform: translate(0, 0) scale(1); }
  100% { opacity: 0; transform: translate(var(--le-dx), var(--le-dy)) scale(0.6); }
}
.le-drop { animation: le-drop 0.35s ease-out both; }
.le-flip { animation: le-flip ${LE_FLIP_MS}ms ease-in-out both; }
.le-win { animation: le-win 0.55s ease-out ${LE_FLIP_MS}ms both; }
.le-lose { animation: le-lose 0.55s ease-out ${LE_FLIP_MS}ms both; }
.le-star-pop { animation: le-star-pop 0.45s ease-out both; }
.le-star-fly { animation: le-star-fly 0.7s ease-in forwards; }
@media (prefers-reduced-motion: reduce) {
  .le-drop, .le-flip, .le-win, .le-lose, .le-star-pop, .le-star-fly {
    animation: none !important;
  }
}
`;

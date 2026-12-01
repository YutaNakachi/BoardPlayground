/**
 * ヘックスの演出（表示専用。ゲーム状態は変更しない）。
 * - 置いたマスのタイルが石の色に光り、石がはずんで置かれ、波紋が広がる
 * - 勝ったときは、つないだ道が始点の辺から終点の辺へ順に点灯し、中心を結ぶ光の線が伸びる
 */

/** 勝ち筋の1マスごとの点灯の遅れ */
export const HEX_PATH_STEP_MS = 70;

export const HEX_FX_CSS = `
  @keyframes hex-pop {
    0% { transform: scale(0.2); opacity: 0; }
    55% { transform: scale(1.22); opacity: 1; }
    78% { transform: scale(0.94); }
    100% { transform: scale(1); opacity: 1; }
  }
  @keyframes hex-flash {
    0% { opacity: 0.85; }
    100% { opacity: 0; }
  }
  @keyframes hex-ripple {
    0% { transform: scale(0.8); opacity: 0.9; }
    100% { transform: scale(2.6); opacity: 0; }
  }
  @keyframes hex-light {
    0% { opacity: 0; transform: scale(0.7); }
    45% { opacity: 1; transform: scale(1.12); }
    100% { opacity: 0.9; transform: scale(1); }
  }
  @keyframes hex-tile-flash {
    0% { opacity: 0; }
    30% { opacity: 0.75; }
    100% { opacity: 0.18; }
  }
  @keyframes hex-draw {
    from { stroke-dashoffset: 1; }
    to { stroke-dashoffset: 0; }
  }
  @keyframes hex-path-glow {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 0.85; }
  }
  .hex-fx-box { transform-box: fill-box; transform-origin: center; }
  .hex-pop { animation: hex-pop 340ms cubic-bezier(0.3, 0.7, 0.4, 1) both; }
  .hex-flash { animation: hex-flash 600ms ease-out both; }
  .hex-ripple { animation: hex-ripple 620ms 80ms cubic-bezier(0.2, 0.7, 0.3, 1) both; }
  .hex-light { animation: hex-light 360ms ease-out both; }
  .hex-tile-flash { animation: hex-tile-flash 700ms ease-out both; }
  .hex-path { stroke-dasharray: 1; animation-name: hex-draw; animation-timing-function: linear; animation-fill-mode: both; }
  .hex-path-glow { animation-name: hex-draw, hex-path-glow; animation-timing-function: linear, ease-in-out; animation-iteration-count: 1, infinite; animation-fill-mode: both, none; }
  @media (prefers-reduced-motion: reduce) {
    .hex-pop, .hex-light, .hex-path, .hex-path-glow { animation: none; }
    .hex-flash, .hex-ripple { animation: none; opacity: 0; }
    .hex-tile-flash { animation: none; opacity: 0.18; }
  }
`;

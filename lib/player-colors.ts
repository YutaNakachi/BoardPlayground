export type PlayerTurnStyle = {
  border: string;
  bg: string;
  dot: string;
  dotShadow: string;
  label: string;
  glow: string;
  sectionBorder: string;
  sectionBg: string;
  sectionRing: string;
  piece: string;
  pieceText: string;
  pieceRing: string;
  fill: string;
  surface: string;
  surfaceBorder: string;
  surfaceText: string;
  /** 駒・石の立体感（ハイライト付きグラデーション）。piece の上に重ねる */
  pieceGradient: string;
  /** TurnBanner / ResultPanel の背景グラデーション（左から右へ薄くなる） */
  bannerGradient: string;
};

/** ローカル対人の席表示・先手選びなどで使う色の呼び名（PLAYER_TURN_STYLES と同じ順） */
export const PLAYER_COLOR_NAMES = [
  "ピンク",
  "ブルー",
  "グリーン",
  "イエロー",
] as const;

export function getPlayerColorName(playerIndex: number): string {
  return PLAYER_COLOR_NAMES[playerIndex % PLAYER_COLOR_NAMES.length];
}

export const PLAYER_TURN_STYLES: PlayerTurnStyle[] = [
  {
    border: "border-accent/70",
    bg: "bg-accent/15",
    dot: "bg-accent",
    dotShadow: "shadow-[0_0_10px_rgba(255,92,138,0.85)]",
    label: "text-accent",
    glow: "shadow-[0_0_28px_rgba(255,92,138,0.15)]",
    sectionBorder: "border-accent/60",
    sectionBg: "bg-accent/5",
    sectionRing: "ring-accent/30",
    piece: "bg-accent",
    pieceText: "text-white",
    pieceRing: "ring-accent/40",
    fill: "#ff5c8a",
    surface: "bg-accent/20",
    surfaceBorder: "border-accent/30",
    surfaceText: "text-accent",
    pieceGradient: "bg-[radial-gradient(circle_at_34%_28%,#ffd3df_0%,#ff5c8a_42%,#b81d52_100%)]",
    bannerGradient: "from-accent/25 via-accent/10 to-transparent",
  },
  {
    border: "border-sky-400/70",
    bg: "bg-sky-500/15",
    dot: "bg-sky-400",
    dotShadow: "shadow-[0_0_10px_rgba(56,189,248,0.9)]",
    label: "text-sky-300",
    glow: "shadow-[0_0_28px_rgba(56,189,248,0.18)]",
    sectionBorder: "border-sky-400/60",
    sectionBg: "bg-sky-500/5",
    sectionRing: "ring-sky-400/30",
    piece: "bg-sky-400",
    pieceText: "text-white",
    pieceRing: "ring-sky-400/40",
    fill: "#38bdf8",
    surface: "bg-sky-500/20",
    surfaceBorder: "border-sky-400/30",
    surfaceText: "text-sky-300",
    pieceGradient: "bg-[radial-gradient(circle_at_34%_28%,#e0f6ff_0%,#38bdf8_42%,#0369a1_100%)]",
    bannerGradient: "from-sky-500/25 via-sky-500/10 to-transparent",
  },
  {
    border: "border-emerald-400/70",
    bg: "bg-emerald-500/15",
    dot: "bg-emerald-400",
    dotShadow: "shadow-[0_0_10px_rgba(52,211,153,0.9)]",
    label: "text-emerald-300",
    glow: "shadow-[0_0_28px_rgba(52,211,153,0.18)]",
    sectionBorder: "border-emerald-400/60",
    sectionBg: "bg-emerald-500/5",
    sectionRing: "ring-emerald-400/30",
    piece: "bg-emerald-400",
    pieceText: "text-white",
    pieceRing: "ring-emerald-400/40",
    fill: "#34d399",
    surface: "bg-emerald-500/20",
    surfaceBorder: "border-emerald-400/30",
    surfaceText: "text-emerald-300",
    pieceGradient: "bg-[radial-gradient(circle_at_34%_28%,#d8fbea_0%,#34d399_42%,#047857_100%)]",
    bannerGradient: "from-emerald-500/25 via-emerald-500/10 to-transparent",
  },
  {
    border: "border-amber-400/70",
    bg: "bg-amber-500/15",
    dot: "bg-amber-400",
    dotShadow: "shadow-[0_0_10px_rgba(251,191,36,0.9)]",
    label: "text-amber-300",
    glow: "shadow-[0_0_28px_rgba(251,191,36,0.18)]",
    sectionBorder: "border-amber-400/60",
    sectionBg: "bg-amber-500/5",
    sectionRing: "ring-amber-400/30",
    piece: "bg-amber-400",
    pieceText: "text-amber-950",
    pieceRing: "ring-amber-400/40",
    fill: "#fbbf24",
    surface: "bg-amber-500/20",
    surfaceBorder: "border-amber-400/30",
    surfaceText: "text-amber-300",
    pieceGradient: "bg-[radial-gradient(circle_at_34%_28%,#fff4c7_0%,#fbbf24_42%,#b45309_100%)]",
    bannerGradient: "from-amber-500/25 via-amber-500/10 to-transparent",
  },
];

export function getPlayerTurnStyle(playerIndex: number): PlayerTurnStyle {
  return PLAYER_TURN_STYLES[playerIndex % PLAYER_TURN_STYLES.length];
}

export function getPlayerFill(playerIndex: number): string {
  return getPlayerTurnStyle(playerIndex).fill;
}

export function playerPieceClasses(playerIndex: number): string {
  const style = getPlayerTurnStyle(playerIndex);
  return `${style.piece} ${style.pieceGradient} ${style.pieceText} ring-1 ring-black/40 shadow-[inset_0_-3px_5px_rgba(0,0,0,0.35),0_2px_5px_rgba(0,0,0,0.55)]`;
}

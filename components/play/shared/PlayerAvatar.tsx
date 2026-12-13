import { getPlayerTurnStyle } from "@/lib/player-colors";

type Props = {
  playerIndex: number;
  /** 表示名（「プレイヤー 1」「あなた」「CPU」やオンラインの名前） */
  label: string;
  size?: "sm" | "md" | "lg";
  /** オンライン対戦中（右下に接続ドット） */
  online?: boolean;
  /** CPU 思考中（点滅ドット） */
  thinking?: boolean;
  className?: string;
};

const SIZE_CLASS = {
  sm: "h-8 w-8 text-sm",
  md: "h-10 w-10 text-base",
  lg: "h-14 w-14 text-xl",
} as const;

function CpuIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="5" y="7" width="14" height="11" rx="3" />
      <path d="M12 3v4M9 12h.01M15 12h.01M9.5 15h5" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

function avatarGlyph(playerIndex: number, label: string) {
  if (label === "CPU") return <CpuIcon />;
  if (label === "あなた" || label === "You") return <PersonIcon />;
  const numbered = label.match(/^(?:プレイヤー|Player|P)\s*(\d+)/);
  if (numbered) return numbered[1];
  const first = Array.from(label.trim())[0];
  return first ?? String(playerIndex + 1);
}

/** 手番・結果表示用のプレイヤー色の丸アイコン（駒と同じ立体グラデーション） */
export function PlayerAvatar({
  playerIndex,
  label,
  size = "md",
  online = false,
  thinking = false,
  className = "",
}: Props) {
  const style = getPlayerTurnStyle(playerIndex);
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-display font-extrabold ring-2 ring-white/15 shadow-[inset_0_-3px_6px_rgba(0,0,0,0.35),0_4px_12px_rgba(0,0,0,0.45)] ${SIZE_CLASS[size]} ${style.piece} ${style.pieceGradient} ${style.pieceText} ${className}`}
      aria-hidden
    >
      {avatarGlyph(playerIndex, label)}
      {thinking ? (
        <span className="absolute -bottom-1 left-1/2 flex -translate-x-1/2 gap-0.5 rounded-full bg-black/70 px-1 py-0.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-1 w-1 animate-pulse rounded-full bg-white motion-reduce:animate-none"
              style={{ animationDelay: `${i * 160}ms` }}
            />
          ))}
        </span>
      ) : null}
      {online ? (
        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-surface-raised" />
      ) : null}
    </span>
  );
}

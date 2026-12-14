import { GOAL_STEP, type RevealedMine } from "@/lib/play/jirai-glico";
import styles from "./jirai.module.css";
import { useEnglish } from "@/hooks/useEnglish";

type Props = {
  positions: readonly [number, number];
  ownMines: readonly number[];
  revealed: readonly RevealedMine[];
  explodeStep?: number | null;
  goal?: boolean;
  jumping?: number | null;
  falling?: boolean;
  playerLabels?: readonly [string, string];
  mineLabels?: readonly [string, string];
};

const steps = Array.from({ length: GOAL_STEP + 1 }, (_, index) => GOAL_STEP - index);
// 準備画面と対局画面は排他的なので、SVG の参照 ID を共通にできる。
const SVG_ID = "jirai-glico-";

function point(step: number) {
  const progress = Math.min(step, GOAL_STEP) / GOAL_STEP;
  return { x: 102 + 342 * progress, y: 324 - 233 * progress, w: 74 - 43 * progress };
}

export function JiraiGlicoStairs({ positions, ownMines, revealed, explodeStep, goal, jumping, falling, playerLabels: labelsProp, mineLabels }: Props) {
  const en = useEnglish();
  const playerLabels = labelsProp ?? (en ? ["First", "Second"] : ["先手", "後手"]);
  const id = SVG_ID;
  const blast = explodeStep == null ? null : point(explodeStep);
  return (
    <svg viewBox="0 0 560 352" className="block w-full rounded-2xl border border-surface-border"
      role="img" aria-label={en ? `Shrine stairway. ${playerLabels[0]} on step ${Math.min(positions[0], GOAL_STEP)}, ${playerLabels[1]} on step ${Math.min(positions[1], GOAL_STEP)}` : `神社の石段。${playerLabels[0]}${Math.min(positions[0], GOAL_STEP)}段、${playerLabels[1]}${Math.min(positions[1], GOAL_STEP)}段`}>
      <defs>
        <linearGradient id={id + "sky"} x2="0%" y2="100%">
          <stop stopColor="hsl(240 26% 17%)" />
          <stop offset=".46" stopColor="hsl(340 28% 43%)" />
          <stop offset="1" stopColor="hsl(25 72% 71%)" />
        </linearGradient>
        <linearGradient id={id + "stone"}>
          <stop stopColor="hsl(27 21% 53%)" />
          <stop offset=".65" stopColor="hsl(26 22% 68%)" />
          <stop offset="1" stopColor="hsl(35 10% 49%)" />
        </linearGradient>
        <radialGradient id={id + "glow"}>
          <stop stopColor="hsl(47 100% 93%)" />
          <stop offset=".32" stopColor="hsl(34 100% 72%)" stopOpacity=".85" />
          <stop offset="1" stopColor="hsl(29 100% 65%)" stopOpacity="0" />
        </radialGradient>
        <path id={id + "tree"} d="M-4 0 -3-71 -21-45 -14-72 -27-67 -12-91 -18-88 0-122 17-87 11-90 29-67 14-72 22-43 4-63 5 0Z" />
        <g id={id + "lantern"}>
          <path d="M-17 0v-5h11v-30h-8v-18h-6l20-13 20 13h-6v18H6v30h11v5Z" fill="hsl(228 13% 17%)" />
          <path d="M-8-51h16v12H-8Z" fill="hsl(35 95% 75%)" />
          <path d="M0-51v12" stroke="hsl(14 20% 34%)" strokeWidth="2" />
        </g>
      </defs>
      <rect width="560" height="352" fill={`url(#${id}sky)`} />
      <circle cx="346" cy="101" r="56" fill={`url(#${id}glow)`} opacity=".6" />
      <circle cx="346" cy="101" r="24" fill="hsl(28 91% 83%)" />
      <path d="M0 175 67 127 103 139 178 105 218 136 280 121 337 164 422 117 477 131 560 98V352H0Z" fill="hsl(319 12% 29%)" />
      <path d="M0 234 43 201 110 193 183 155 222 173 301 160 361 179 424 132 473 112 560 137V352H0Z" fill="hsl(253 10% 24%)" />
      {Array.from({ length: 17 }, (_, index) => (
        <use key={index} href={`#${id}tree`} fill="hsl(248 12% 20%)"
          transform={`translate(${index * 35} ${244 - index * 6 + (index % 3) * 8}) scale(${.48 + (index % 4) * .16})`} />
      ))}
      <path d="M0 272 82 246 158 253 220 211 282 195 347 157 420 112 480 98 560 124V352H0Z" fill="hsl(218 14% 17%)" />
      {Array.from({ length: 10 }, (_, index) => (
        <use key={index} href={`#${id}tree`} fill={index % 2 ? "hsl(218 15% 15%)" : "hsl(218 19% 13%)"}
          transform={`translate(${244 + index * 35} ${351 - index * 16}) scale(${1.12 - index * .06})`} />
      ))}
      <g className={blast ? styles.shake : undefined}>
        {steps.map((step) => {
          const { x, y, w } = point(step);
          return (
            <g key={step}>
              <path d={`M${x - w} ${y}h${2 * w}l7 4H${x - w + 7}Z`} fill={`url(#${id}stone)`} />
              <path d={`M${x - w + 7} ${y + 4}h${2 * w}v3h${-2 * w}Z`} fill="hsl(270 4% 31%)" />
              {step % 3 === 0 && <path d={`M${x - w + 10} ${y + 2}h${w * .32}`} stroke="hsl(87 19% 38%)" />}
            </g>
          );
        })}
        <g transform="translate(444 91)">
          {goal && <circle cy="-24" r="68" fill={`url(#${id}glow)`} className={styles.goal} />}
          <path d="M-21 0l3-52h6l-1 52m34 0-3-52h-6l1 52M-29-38h58v5h-58Z" fill="hsl(9 47% 45%)" />
          <path d="M-33-61Q0-51 33-61l-4 8Q0-45-29-53Z" fill="hsl(250 17% 17%)" />
          <path d="M-27-50h54v5h-54Z" fill="hsl(14 53% 59%)" />
        </g>
        {[0, 12, 26, 38].map((step, index) => {
          const { x, y, w } = point(step);
          return <use key={step} href={`#${id}lantern`} transform={`translate(${index % 2 ? x + w + 16 : x - w - 13} ${y + 4}) scale(${.77 - index * .13})`} />;
        })}
        {steps.filter((step) => step === GOAL_STEP || step % 10 === 0).map((step) => {
          const { x, y, w } = point(step);
          return <text key={step} x={x + w + 15} y={y + 12} fill="hsl(25 63% 91%)" fontSize="18" fontWeight="700">{step}</text>;
        })}
        {ownMines.map((step) => {
          const { x, y } = point(step);
          return <path key={step} d={`M${x} ${y - 4}l6 5-6 5-6-5Z`} fill="hsl(38 94% 74%)" stroke="hsl(20 32% 25%)">
            {mineLabels && <title>{en ? `Your trap: step ${step}` : `あなたの地雷：${step}段`}</title>}
          </path>;
        })}
        {revealed.map((mine) => {
          const { x, y } = point(mine.step);
          const cx = x + (mine.owner === 0 ? -10 : 10);
          return <ellipse key={`${mine.owner}-${mine.step}`} cx={cx} cy={y + 2}
            rx={mine.disabled ? 9 : 5} ry="3.5" fill={mine.disabled ? "hsl(270 9% 15%)" : "hsl(38 90% 76%)"}>
            {mineLabels && <title>{en ? `${mineLabels[mine.owner]}’s trap: step ${mine.step}` : `${mineLabels[mine.owner]}の地雷：${mine.step}段`}</title>}
          </ellipse>;
        })}
        {positions.map((step, player) => {
          const { x, y } = point(step);
          return (
            <g key={player} transform={`translate(${x + (player === 0 ? -17 : 17)} ${y + 4})`}>
              <ellipse rx="9" ry="2.7" fill="hsl(250 14% 16%)" opacity=".6" />
              <g key={step} className={jumping === player ? (falling ? styles.tumble : styles.hop) : undefined}>
                <g fill="currentColor" className={player === 0 ? "text-rose-300" : "text-sky-300"} stroke="hsl(245 14% 17%)" strokeWidth="1.4">
                  <circle cy="-27" r="5" />
                  <path d="M-5-21q5-3 10 0l5 9-4 2-3-5v6l4 8-5 1-3-7-3 7-5-1 4-8v-6l-3 5-4-2Z" />
                </g>
              </g>
            </g>
          );
        })}
      </g>
      {blast && (
        <g transform={`translate(${blast.x} ${blast.y})`}>
          <circle r="43" fill={`url(#${id}glow)`} className={styles.flash} />
          <path d="M-21-5a12 12 0 0 1 9-16 15 15 0 0 1 29 4 13 13 0 1 1-2 25h-25a12 12 0 0 1-11-13Z"
            fill="hsl(300 8% 36%)" className={styles.smoke} />
        </g>
      )}
      {goal && Array.from({ length: 28 }, (_, index) => (
        <g key={index} transform={`translate(${341 + (index * 37) % 202} ${18 + (index * 23) % 104})`}>
          <rect width="5" height="9" rx="1" fill="currentColor"
            className={`${styles.confetti} ${["text-amber-200", "text-rose-300", "text-sky-200"][index % 3]}`}
            style={{ animationDelay: `${index * 22}ms` }} />
        </g>
      ))}
    </svg>
  );
}

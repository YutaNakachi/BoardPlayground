import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { useId } from "react";
import { role, type Card } from "@/lib/play/monk-memory";

function Crest({ card }: { card: Exclude<Card, "坊主"> }) {
  switch (card) {
    case "松":
      return <path d="M10 36h28L27 25h8L26 15h5L24 5l-7 10h5L13 25h8zM21 35h6v8h-6z" />;
    case "竹":
      return <path d="M20 5h6v10h-6zm0 12h6v11h-6zm0 13h6v13h-6zm8-10Q28 6 44 5q-4 12-16 15M18 27Q5 24 3 11q13 3 15 16m10 8q4-12 16-11-4 10-16 11" />;
    case "月":
      return <path d="M31 4A20 20 0 1 0 44 30 17 17 0 0 1 31 4M34 9l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />;
    case "鶴":
      return <path d="M23 24 2 7l8 23 12 4 2 9 3-10 11-4 8-20-18 14 3-13 8-2-9-3-4 3z" />;
    case "雪":
      return [0, 60, 120].map(angle => (
        <path key={angle} transform={`rotate(${angle} 24 24)`} d="M24 3v42M17 8l7 7 7-7M17 40l7-7 7 7" stroke="currentColor" strokeWidth="3" fill="none" />
      ));
    case "藤":
      return <path d="M5 5q19 8 38 0v4L5 9zM6 11q14 0 4 15-8-8-4-15m30 0q14 0 3 15-8-8-3-15M13 12q12 0 9 10-9-1-9-10m22 0q-12 0-9 10 9-1 9-10M15 23q10 0 8 9-8 0-8-9m18 0q-10 0-8 9 8 0 8-9M24 32q9 5 0 13-9-8 0-13" />;
    case "桜":
    case "梅":
      return <>
        {[0, 72, 144, 216, 288].map(angle => (
          <path key={angle} transform={`rotate(${angle} 24 24)`} d={card === "桜" ? "M24 20Q12 12 19 3l5 4 5-4q7 9-5 17" : "M24 20C0-1 48-1 24 20"} />
        ))}
        <circle cx="24" cy="24" r="3" />
      </>;

  }
}

export function Portrait({ kind }: { kind: ReturnType<typeof role> }) {
  const princess = kind === "姫";
  const robe = princess ? "fill-accent-strong" : kind === "坊主" ? "fill-board-wood" : "fill-surface-overlay";
  return (
    <svg aria-hidden viewBox="0 0 64 64" className="size-full fill-board-ink">
      <circle cx="32" cy="32" r="31" className="fill-board-kaya-hi" />
      <circle cx="32" cy="32" r="28" className="fill-none stroke-board-maple-dark" />
      {princess && <path d="M10 49Q7 6 32 6t22 43L32 59z" />}
      <path d="M9 50q23-26 46 0-23 24-46 0" className={robe} />
      <path d="M21 42l11 10 11-10-11 16z" className="fill-fg" />
      <rect x="15" y="13" width="34" height="32" rx="15" className="fill-fg stroke-board-wood" />
      {kind === "殿" && <path d="M16 27Q12 11 27 12L26 4q6-5 12 0l-1 8q15-1 11 15l-6-7H22z" />}
      {princess && <>
        <path d="M14 30Q11 9 32 9t18 21l-6-11-2 5H22l-2-5z" />
        <circle cx="46" cy="16" r="6" className="fill-accent" />
        <circle cx="46" cy="16" r="2" className="fill-board-kaya-hi" />
      </>}
      {kind === "坊主" && <>
        <circle cx="32" cy="23" r="1.8" />
        {[0,1,2,3,4].map(i => <circle key={i} cx={20+i*6} cy={54-Math.abs(i-2)*3} r="2.6" className="fill-accent-warm" />)}
      </>}
      <path d="M22 30q3 3 6 0m8 0q3 3 6 0m-13 7q3 2 6 0" fill="none" className="stroke-board-ink" strokeWidth="2" strokeLinecap="round" />
      {kind === "殿" && <path d="M32 34q-6-1-10 5l10-2 10 2q-4-6-10-5" />}
    </svg>
  );
}

export function MonkCard({ card, number }: { card: Card | null; number: number }) {
  const en = useEnglish();
  const id = useId();
  if (!card) return (
    <span aria-hidden className="absolute inset-0 grid place-items-center overflow-hidden rounded-lg bg-surface-overlay">
      <svg className="absolute inset-0 size-full text-board-maple-hi/30">
        <defs>
          <pattern id={id} width="24" height="12" patternUnits="userSpaceOnUse">
            <path fill="none" stroke="currentColor" d="M0 12a12 12 0 0 1 24 0M4 12a8 8 0 0 1 16 0M8 12a4 4 0 0 1 8 0" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
      <span className="absolute inset-1 rounded border border-board-maple-hi/60" />
      <span className="relative grid size-8 place-items-center rounded-full border border-board-maple-hi bg-surface font-display text-sm text-board-kaya-hi">{number}</span>
    </span>
  );
  const kind = role(card);
  return (
    <span aria-hidden className="absolute inset-0 flex flex-col items-center justify-center rounded-lg bg-board-kaya-hi text-board-ink">
      <span className={card === "坊主" ? "size-3/5" : "size-1/2"}>
        {card === "坊主" ? <Portrait kind={kind} /> : (
          <svg viewBox="0 0 48 48" className={`size-full fill-current ${kind === "姫" ? "text-accent-strong" : ""}`}>
            <Crest card={card} />
          </svg>
        )}
      </span>
      {en ? (
        <span className="text-[10px] font-bold leading-tight sm:text-xs">
          {englishLabel(kind)}
          {card !== "坊主" && <span className="block">{englishLabel(card)}</span>}
        </span>
      ) : <span className="font-serif text-sm font-bold sm:text-base">{card === "坊主" ? card : `${kind}・${card}`}</span>}
    </span>
  );
}

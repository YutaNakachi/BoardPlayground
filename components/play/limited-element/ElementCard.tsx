import type { CSSProperties } from "react";
import { ELEMENT_LABEL, ELEMENT_LABEL_EN } from "@/lib/play/limited-element/labels";
import { useEnglish } from "@/hooks/useEnglish";
import { ELEMENT_KINDS, type ElementHand, type ElementKind } from "@/lib/play/limited-element";

const HAND_SHAPES = {
  rock: "M17 54 12 37Q11 30 17 26L17 20Q17 14 24 14Q27 8 34 11Q39 7 44 12Q52 10 55 18L57 35Q57 43 48 50V58H20Z M24 14 25 28 M34 11 35 26 M44 12 45 26 M17 26Q22 23 27 28L34 34Q39 41 33 44L24 39",
  scissors: "M21 57 15 40Q12 33 18 29L22 30 16 11Q14 5 19 4Q24 3 26 9L33 26 43 6Q46 1 50 4Q54 6 51 13L45 30Q53 28 54 36Q60 41 51 49L46 57Z M22 30 32 37Q36 43 31 46L23 41 M45 30 39 39Q38 44 44 45L51 40",
  paper: "M20 59 11 39Q8 33 12 30Q16 27 21 34L23 37 18 14Q17 8 21 7Q26 6 28 13L32 26 31 7Q31 2 36 2Q41 2 41 8L42 25 45 9Q46 4 51 5Q55 6 54 12L51 30 56 20Q58 16 62 18Q65 20 63 25L57 43Q55 50 48 54V59Z M23 37Q34 34 39 46",
} satisfies Record<ElementKind, string>;

export function ElementCard({ kind }: { kind?: ElementKind }) {
  const en = useEnglish();
  if (!kind) {
    return (
      <div className="le-card-face le-card-back" aria-label={en ? "Face-down card" : "伏せ札"} role="img">
        <svg aria-hidden="true" viewBox="0 0 60 84" className="h-full w-full">
          <path d="M8 5H52L55 8V76L52 79H8L5 76V8Z M30 19 46 42 30 65 14 42Z M30 28 40 42 30 56 20 42Z" fill="none" stroke="currentColor" />
          <circle cx="30" cy="42" r="3" fill="currentColor" />
        </svg>
      </div>
    );
  }

  return (
    <div className={`le-card-face le-card-front le-${kind}`}>
      <svg aria-hidden="true" viewBox="6 0 60 63" className="h-[59%] w-[80%]">
        <path d={HAND_SHAPES[kind]} fill="currentColor" fillOpacity=".25" stroke="currentColor" strokeWidth="2.7" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span>{en ? ELEMENT_LABEL_EN[kind] : ELEMENT_LABEL[kind]}</span>
    </div>
  );
}

export function StarBadge({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`le-star ${className}`} />;
}

export function ElementHandFan({
  hand, legal, picked, onPick,
}: {
  hand: ElementHand;
  legal: readonly ElementKind[];
  picked: ElementKind | null;
  onPick: (kind: ElementKind) => void;
}) {
  const en = useEnglish();
  return (
    <div className="le-fan" role="group" aria-label={en ? "Your cards" : "手札"}>
      {ELEMENT_KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          className="le-hand-card"
          aria-label={en ? `${ELEMENT_LABEL_EN[kind]}, ${hand[kind]} left` : `${ELEMENT_LABEL[kind]}、残り${hand[kind]}枚`}
          aria-pressed={picked === kind}
          disabled={!legal.includes(kind)}
          onClick={() => onPick(kind)}
        >
          {Array.from({ length: Math.max(0, hand[kind] - 1) }, (_, index) => (
            <span key={index} aria-hidden="true" className="le-card-layer" style={{ "--layer": index + 1 } as CSSProperties} />
          ))}
          <ElementCard kind={kind} />
          <span aria-hidden="true" className="le-hand-count">×{hand[kind]}</span>
        </button>
      ))}
    </div>
  );
}

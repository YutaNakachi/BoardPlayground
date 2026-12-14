import { HAND_SHORT, HAND_STEPS, type JankenHand } from "@/lib/play/jirai-glico";
import styles from "./jirai.module.css";
import { useEnglish } from "@/hooks/useEnglish";

const namesEn: Record<JankenHand, string> = { rock: "Rock", scissors: "Scissors", paper: "Paper" };

const words: Record<JankenHand, string> = {
  rock: "グリコ",
  scissors: "チヨコレイト",
  paper: "パイナツプル",
};

const shapes: Record<JankenHand, string> = {
  rock: "M11 37 8 24q-1-6 5-6v-5q0-5 6-4 3-6 9-2 5-4 9 1 7-1 8 6v10q0 8-7 13v8H17v-5Z",
  scissors: "M14 36 8 27q-2-4 1-6 3-2 6 2l4 4-7-19q-1-5 3-6 4-1 6 4l8 16 5-17q2-5 6-3 3 1 2 6l-4 18q8 0 7 7-1 5-7 8v5H18v-5Z",
  paper: "M13 37 5 25q-2-4 1-6 3-2 6 2l5 6-4-18q-1-5 3-6 4-1 5 4l3 13-1-16q0-4 4-4t4 4l1 16 3-15q1-4 5-3 3 1 3 5l-2 17 4-8q2-4 5-2 3 1 1 5l-5 15q-2 6-8 8v4H18v-5Z",
};

export function JiraiGlicoHand({ hand }: { hand: JankenHand }) {
  const en = useEnglish();
  return (
    <>
      <svg viewBox="0 0 54 48" className="mx-auto h-7 w-8" aria-hidden="true">
        <path d={shapes[hand]} fill="currentColor" />
      </svg>
      <span className="block text-xs font-bold">{en ? namesEn[hand] : HAND_SHORT[hand]}</span>
      <span className="block whitespace-nowrap text-[11px] leading-4 text-fg-muted">
        {en ? `+${HAND_STEPS[hand]} steps` : `${words[hand]} +${HAND_STEPS[hand]}`}
      </span>
    </>
  );
}

export function JiraiGlicoReveal({ hands, labels, ready = [true, true] }: {
  hands: readonly [JankenHand, JankenHand] | null;
  labels: readonly [string, string];
  ready?: readonly [boolean, boolean];
}) {
  const en = useEnglish();
  return (
    <div className="grid grid-cols-2 gap-2 text-center">
      {labels.map((label, seat) => (
        <div key={seat} className="rounded-lg border border-surface-border bg-surface-raised p-1.5">
          <div className="text-xs text-fg-muted">{label}</div>
          {hands ? (
            <div className={`${styles.flip} ${seat === 0 ? "text-rose-300" : "text-sky-300"}`}>
              <JiraiGlicoHand hand={hands[seat as 0 | 1]} />
            </div>
          ) : ready[seat as 0 | 1] ? (
            <div className={`${styles.cardBack} flex h-[3.75rem] items-center justify-center text-xs font-semibold text-fg`}>{en ? "Face down" : "伏せ札"}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

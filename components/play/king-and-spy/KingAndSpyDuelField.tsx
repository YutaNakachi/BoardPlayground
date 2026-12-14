"use client";

import { englishLabel } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import type { CSSProperties } from "react";
import { KingAndSpyPlayingCard } from "@/components/play/king-and-spy/KingAndSpyPlayingCard";
import type { DuelFieldState } from "@/components/play/king-and-spy/useKingAndSpyDuelField";
import { RESULT_DELAY_MS, revealOutcome } from "@/components/play/king-and-spy/kingAndSpyFx";
import { CARD_KIND_LABEL } from "@/lib/play/king-and-spy/labels";
import type {
  KingAndSpyPublicState,
  KingAndSpyRoundRecord,
} from "@/lib/play/king-and-spy/types";
import { playSfx, useSfxOnChange } from "@/hooks/useSfx";

type Props = {
  field: DuelFieldState;
  labels: [string, string];
  mySeat: 0 | 1;
  lastReveal: KingAndSpyPublicState["lastReveal"];
  roundHistory: KingAndSpyRoundRecord[];
  /** 公開演出の再生中（裏のまま溜め → めくり → 勝敗） */
  revealing?: boolean;
};

const SPARK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export function KingAndSpyDuelField({
  field,
  labels,
  mySeat,
  lastReveal,
  roundHistory,
  revealing = false,
}: Props) {
  const en = useEnglish();
  const bothOpen = field[0].revealed && field[1].revealed;
  const c0 = field[0].card;
  const c1 = field[1].card;
  const bothFaceDown =
    field[0].faceDownOnField &&
    field[1].faceDownOnField &&
    !field[0].revealed &&
    !field[1].revealed;
  // 勝敗の光は、両方が表になったあとだけ（裏向きの中身は使わない）
  const outcome = bothOpen && c0 && c1 ? revealOutcome(c0.kind, c1.kind) : null;

  // 効果音も公開された情報だけで鳴らす：
  // 裏向きで場に出た（枚数だけ）→ カードを置く音、両方めくれた → めくる音と勝敗の音
  const faceDownCount = field.filter((s) => s.faceDownOnField && !s.revealed).length;
  useSfxOnChange(faceDownCount, (n, prev) => {
    if (n > prev) playSfx("card-pick");
  });
  useSfxOnChange(outcome && c0 && c1 ? `${c0.id}:${c1.id}` : null, () => {
    playSfx("card-flip");
    if (!outcome) return;
    playSfx(outcome[0] === "tie" ? "select" : "capture", { delayMs: RESULT_DELAY_MS });
  });

  let openResult: import("react").ReactNode = null;
  if (bothOpen && c0 && c1) {
    if (c0.kind === "citizen" && c1.kind === "citizen") {
      openResult = (
        <p className="ks-fade-up mt-2 text-center text-sm text-slate-300">
          {en ? "Two citizens. Continue this round." : "市民同士の引き分け。このラウンドを続けます"}
        </p>
      );
    } else {
      const fromReveal =
        lastReveal &&
        lastReveal.cards[0].id === c0.id &&
        lastReveal.cards[1].id === c1.id
          ? lastReveal
          : null;
      const fromHistory = roundHistory.at(-1);
      const recipientSeat = fromReveal?.recipientSeat ?? fromHistory?.winnerSeat;
      const points = fromReveal?.pointsAwarded ?? fromHistory?.pointsAwarded;

      if (recipientSeat !== undefined && points !== undefined) {
        openResult = (
          <p className="ks-fade-up mt-2 text-center text-sm font-medium text-white">
            <span className="text-slate-300">
              {en ? englishLabel(CARD_KIND_LABEL[c0.kind]) : CARD_KIND_LABEL[c0.kind]} {en ? "vs" : "対"} {en ? englishLabel(CARD_KIND_LABEL[c1.kind]) : CARD_KIND_LABEL[c1.kind]}
            </span>
            <span className="mx-2 text-slate-500" aria-hidden>→</span>
            <span className="text-indigo-200">
              {labels[recipientSeat]} +{points}
            </span>
          </p>
        );
      }
    }
  }

  return (
    <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-b from-slate-900/90 to-slate-950/90 p-3 shadow-inner shadow-black/40 sm:p-4">
      <p className="text-center text-xs font-medium tracking-wide text-indigo-300/80">
        {en ? "Showdown" : "対決エリア"}
      </p>
      <div className="relative mt-2 flex items-end justify-center gap-4 sm:mt-4 sm:gap-10">
        {outcome && outcome[0] !== "tie" ? (
          <div
            className="pointer-events-none absolute left-1/2 top-[55%] z-20 h-0 w-0"
            aria-hidden
          >
            <span
              className="ks-clash absolute left-0 top-0 h-24 w-24 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(255,251,235,0.95) 0%, rgba(253,224,71,0.7) 22%, rgba(251,146,60,0.35) 45%, transparent 68%)",
                mixBlendMode: "screen",
              }}
            />
            {SPARK_ANGLES.map((a) => (
              <span
                key={a}
                className="ks-spark absolute left-0 top-0 h-5 w-[3px] rounded-full bg-amber-100"
                style={
                  {
                    "--ks-a": `${a + 22}deg`,
                    boxShadow: "0 0 6px rgba(251,191,36,0.9)",
                  } as CSSProperties
                }
              />
            ))}
          </div>
        ) : null}
        {([0, 1] as const).map((seat) => {
          const slot = field[seat];
          const show = slot.faceDownOnField || slot.revealed;
          const stage = slot.revealed
            ? "ks-flip"
            : bothFaceDown
              ? revealing
                ? "ks-charge"
                : "ks-breathe"
              : "";
          const result = outcome ? `ks-${outcome[seat]}` : "";
          return (
            <div key={seat} className="flex flex-col items-center gap-1 sm:gap-2">
              <span
                className={`text-xs ${seat === mySeat ? "text-indigo-300" : "text-fg-subtle"}`}
              >
                {labels[seat]}
              </span>
              <div className="flex h-[8rem] w-[5.6rem] items-center justify-center sm:h-[9.5rem] sm:w-[6.75rem]">
                {show ? (
                  <div className="ks-drop">
                    <div className={stage}>
                      <div className={`relative ${result}`}>
                        <KingAndSpyPlayingCard
                          card={slot.card}
                          faceDown={slot.faceDownOnField && !slot.revealed}
                          flipped={slot.revealed}
                          size="field"
                          ariaLabel={
                            slot.revealed && slot.card
                              ? en ? `${labels[seat]} revealed` : `${labels[seat]}の公開カード`
                              : en ? `${labels[seat]} face down` : `${labels[seat]}の裏向きカード`
                          }
                        />
                        {outcome?.[seat] === "win" ? (
                          <span
                            className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
                            aria-hidden
                          >
                            <span
                              className="ks-shine absolute inset-y-0 left-0 w-1/2"
                              style={{
                                background:
                                  "linear-gradient(90deg, transparent, rgba(255,251,235,0.75), transparent)",
                                mixBlendMode: "screen",
                              }}
                            />
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className="h-[8rem] w-[5.6rem] rounded-xl border border-dashed border-slate-700/60 bg-slate-900/30 sm:h-[9.5rem] sm:w-[6.75rem]"
                    aria-hidden
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      {openResult}
    </div>
  );
}

"use client";

import Image from "next/image";
import type { SmuggleRound } from "@/lib/play/coin-smuggling";
import styles from "./smuggle.module.css";

const ART = "/games/coin-smuggling";

export type SmuggleSceneView =
  | { kind: "pack"; coins: number }
  | { kind: "closed" }
  | { kind: "reveal"; round: SmuggleRound };

const OUTCOME_STAMP: Record<SmuggleRound["outcome"], { label: string; className: string }> = {
  passed: { label: "通過", className: "border-emerald-300 text-emerald-200" },
  missed: { label: "見逃し", className: "border-amber-300 text-amber-200" },
  caught: { label: "没収", className: "border-red-400 text-red-300" },
};

/** カバンの中のコイン（開いたカバンの内側に、2段で並べる） */
function CoinsInCase({ count, animate }: { count: number; animate: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-[17%] bottom-[19%] top-[64%] flex flex-wrap-reverse content-start items-end justify-center gap-x-[1.5%]">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`relative -my-[2%] block aspect-square w-[16%] ${animate ? styles.coinIn : ""}`}
          style={animate ? { animationDelay: `${i * 70}ms` } : undefined}
        >
          <Image src={`${ART}/coin.webp`} alt="" fill sizes="48px" className="origin-bottom scale-y-[0.62] object-contain drop-shadow-[0_3px_2px_rgba(0,0,0,0.6)]" />
        </span>
      ))}
    </div>
  );
}

/**
 * 税関のカウンターとカバン。詰めるとき（運び屋だけが見る）、閉じたカバン、開いた結果の3つの見せ方。
 */
export function SmuggleScene({ view, label }: { view: SmuggleSceneView; label: string }) {
  const open =
    view.kind === "pack" ||
    (view.kind === "reveal" && view.round.action !== "pass" && view.round.outcome !== "missed");
  const coins =
    view.kind === "pack" ? view.coins : view.kind === "reveal" && open ? view.round.carried : 0;
  const caseClass =
    view.kind === "closed"
      ? styles.drop
      : view.kind === "reveal" && view.round.action === "pass"
        ? styles.passOut
        : "";

  return (
    <div className={`${styles.scene} bg-surface-base ring-1 ring-surface-border`} role="img" aria-label={label}>
      <Image src={`${ART}/scene.webp`} alt="" fill priority sizes="(min-width: 640px) 36rem, 100vw" className="object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/20" />

      <div className={`${styles.case} aspect-square`} key={view.kind === "reveal" ? `r${view.round.round}` : view.kind}>
        <Image
          src={`${ART}/${open ? "case-open" : "case-closed"}.webp`}
          alt=""
          fill
          sizes="(min-width: 640px) 20rem, 56vw"
          className={`object-contain ${caseClass}`}
        />
        {open ? <CoinsInCase count={coins} animate={view.kind === "reveal"} /> : null}
      </div>

      {view.kind === "reveal" && view.round.action === "light" ? <div className={styles.scan} /> : null}
      {view.kind === "reveal" && view.round.action === "full" ? <div className={styles.flash} /> : null}
      {view.kind === "reveal" && view.round.outcome === "caught" ? <div className={styles.alarm} /> : null}

      {view.kind === "reveal" ? (
        <div
          className={`absolute left-1/2 top-[30%] rounded-lg border-4 bg-black/45 px-4 py-1 font-display text-3xl font-black tracking-widest sm:text-4xl ${OUTCOME_STAMP[view.round.outcome].className} ${styles.stamp}`}
          style={{ animationDelay: view.round.action === "pass" ? "500ms" : "1300ms" }}
          aria-hidden
        >
          {OUTCOME_STAMP[view.round.outcome].label}
        </div>
      ) : null}
    </div>
  );
}

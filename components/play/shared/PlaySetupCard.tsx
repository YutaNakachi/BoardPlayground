import type { ReactNode } from "react";
import { SetupHeroArt } from "@/components/play/shared/SetupHeroArt";
import {
  SELECTABLE_DISABLED_CLASS,
  selectableClass,
} from "@/lib/chip-styles";

/** 準備画面でブロック間の縦間隔（PlaySetupCard 直下の子要素） */
export const PLAY_SETUP_STACK_CLASS = "flex flex-col items-center gap-8";

type Props = {
  title: string;
  description: string;
  children: ReactNode;
};

export function PlaySetupStack({ children }: { children: ReactNode }) {
  return <div className={PLAY_SETUP_STACK_CLASS}>{children}</div>;
}

type SectionProps = {
  label?: string;
  children: ReactNode;
  /** ラベル下の補足（小さめグレー） */
  hint?: ReactNode;
  className?: string;
};

/** ラベル + コントロール1組（ブロック内は gap-2） */
export function PlaySetupSection({
  label,
  children,
  hint,
  className,
}: SectionProps) {
  return (
    <section
      className={["flex flex-col gap-2", className].filter(Boolean).join(" ")}
    >
      {label ? (
        <p className="text-center text-xs text-fg-muted">{label}</p>
      ) : null}
      {children}
      {hint ? (
        <div className="text-center text-xs text-fg-subtle">{hint}</div>
      ) : null}
    </section>
  );
}

export function PlaySetupCard({ title, description, children }: Props) {
  return (
    <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-surface-border bg-surface-raised p-5 text-center shadow-[0_18px_40px_-18px_rgba(0,0,0,0.8)] animate-rise-in motion-reduce:animate-none sm:p-8">
      <SetupHeroArt />
      <h2 className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-fg-muted">{description}</p>
      <div className={`mt-6 sm:mt-8 ${PLAY_SETUP_STACK_CLASS}`}>{children}</div>
    </div>
  );
}

/** 準備画面のモード切替（ローカル/オンライン、対人/CPU）。セグメント型のトグル */
export const SETUP_SEGMENT_GROUP_CLASS =
  "inline-flex rounded-full bg-surface-base/80 p-1 ring-1 ring-surface-border";

export function setupSegmentClass(active: boolean): string {
  return `min-h-10 min-w-[6.5rem] rounded-full px-5 text-sm font-semibold transition motion-reduce:transition-none ${
    active
      ? "bg-accent-strong text-white shadow-md shadow-accent/25"
      : "text-fg/80 hover:bg-surface-overlay hover:text-fg"
  }`;
}

export function setupSegmentDisabledClass(): string {
  return "min-h-10 min-w-[6.5rem] cursor-not-allowed rounded-full px-5 text-sm font-semibold text-fg-subtle opacity-60";
}

export function setupPillClass(active: boolean): string {
  return `min-h-11 rounded-full px-5 text-sm font-medium transition ${selectableClass(active)}`;
}

/** オンライン未対応など、選択不可の pill */
export function setupPillDisabledClass(): string {
  return `min-h-11 rounded-full px-5 text-sm font-medium ${SELECTABLE_DISABLED_CLASS}`;
}

import type { ReactNode } from "react";

/**
 * サイト共通のバッジ（プレイ形式・対応状況）。形はピル（rounded-full）で統一。
 * 色の意味: online = エメラルド / cpu = スカイ / local = バイオレット / muted = 中立
 */
export type BadgeVariant = "online" | "cpu" | "local" | "muted";

const VARIANT_CLASS: Record<BadgeVariant, string> = {
  online: "bg-emerald-500/20 text-emerald-200 ring-emerald-400/35",
  cpu: "bg-sky-500/20 text-sky-200 ring-sky-400/35",
  local: "bg-violet-500/20 text-violet-200 ring-violet-400/35",
  muted: "bg-surface-overlay text-fg/85 ring-surface-border",
};

export const BADGE_BASE_CLASS =
  "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1";

export function badgeClass(variant: BadgeVariant): string {
  return `${BADGE_BASE_CLASS} ${VARIANT_CLASS[variant]}`;
}

type Props = {
  variant: BadgeVariant;
  children: ReactNode;
  className?: string;
};

export function Badge({ variant, children, className = "" }: Props) {
  return (
    <span className={`${badgeClass(variant)} ${className}`.trim()}>
      {children}
    </span>
  );
}

export function OnlineBadge({ className }: { className?: string }) {
  return (
    <Badge variant="online" className={className}>
      オンライン可
    </Badge>
  );
}

export function CpuBadge({ className }: { className?: string }) {
  return (
    <Badge variant="cpu" className={className}>
      CPU対戦可
    </Badge>
  );
}

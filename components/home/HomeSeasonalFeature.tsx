"use client";

import Link from "@/components/AppLink";
import { useJstToday } from "@/hooks/useJstToday";
import { getSeasonalFeature } from "@/lib/seasonal-feature";

/** 期間限定の特集。期間外は何も出さない */
export function HomeSeasonalFeature({ builtOn }: { builtOn: string }) {
  const feature = getSeasonalFeature(useJstToday(builtOn));
  if (!feature) return null;
  return (
    <Link
      href={feature.href}
      className="mb-6 flex min-h-11 items-center gap-3 rounded-2xl border border-accent/40 bg-gradient-to-r from-accent/20 to-surface-raised px-4 py-3 hover:border-accent sm:mb-8 sm:px-6 sm:py-4"
    >
      <span className="min-w-0">
        <span className="inline-block rounded-full bg-accent-strong px-3 py-1 text-xs font-bold text-white">{feature.label}</span>
        <span className="mt-2 block font-display font-bold sm:text-lg">{feature.title}</span>
        <span className="mt-1 block text-sm text-fg-muted">
          {feature.scenes.map((scene, i) => (
            <span key={scene} className="inline-block">
              {i > 0 ? <span className="px-1.5">/</span> : null}
              {scene}
            </span>
          ))}
        </span>
      </span>
      <span aria-hidden className="ml-auto text-xl text-accent">→</span>
    </Link>
  );
}

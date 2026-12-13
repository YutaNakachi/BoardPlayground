"use client";

import { useEnglish } from "@/hooks/useEnglish";
import { useEffect, useRef } from "react";
import type { GameRulesDocument } from "@/lib/game-rules";
import { GameRulesView } from "@/components/rules/GameRulesView";
import { useFocusTrap } from "@/hooks/useFocusTrap";

type Props = {
  rules: GameRulesDocument;
  open: boolean;
  onClose: () => void;
};

export function GameRulesOverlay({ rules, open, onClose }: Props) {
  const en = useEnglish();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open, { onEscape: onClose });

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 p-0 sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={en ? `How to play ${rules.title}` : `${rules.title}のルール`}
        className="mx-auto flex h-full max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-none border border-surface-border bg-surface shadow-2xl sm:my-auto sm:h-[min(90vh,900px)] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <GameRulesView rules={rules} variant="overlay" onClose={onClose} />
      </div>
    </div>
  );
}

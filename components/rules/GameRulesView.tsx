"use client";

import { useEnglish } from "@/hooks/useEnglish";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { GameRulesDocument } from "@/lib/game-rules";
import { RulesMarkdown } from "@/components/rules/RulesMarkdown";
import { getSiteHeaderScrollOffset } from "@/lib/site-header";

type Props = {
  rules: GameRulesDocument;
  onClose?: () => void;
  variant?: "page" | "overlay";
  /** ルール本文の途中（遊び方がひととおりわかったところ）に差し込む内容 */
  midSlot?: ReactNode;
};

/**
 * midSlot を置く節の id。ルールの説明が終わり「〜のコツ」に入る手前の章
 * （なければ遊び方がひととおりわかる章、それもなければ見出しの真ん中あたり）の、
 * 下の小見出しまで含めた最後の節。
 */
export function midSlotSectionId(sections: GameRulesDocument["sections"]): string | undefined {
  const top = sections.filter((section) => section.level === 2);
  const tipsIndex = top.findIndex((section) => section.title.includes("コツ"));
  const anchor =
    (tipsIndex > 0 ? top[tipsIndex - 1] : undefined) ??
    top.find((section) => section.title.includes("ゲームの終わり方")) ??
    top.find((section) => section.title.includes("手番の流れ")) ??
    (top.length >= 3 ? top[Math.floor((top.length - 1) / 2)] : undefined);
  if (!anchor) return undefined;
  let index = sections.indexOf(anchor);
  while (sections[index + 1]?.level === 3) index += 1;
  return sections[index]?.id;
}

export function GameRulesView({ rules, onClose, variant = "page", midSlot }: Props) {
  const en = useEnglish();
  const midSlotAfter = midSlot ? midSlotSectionId(rules.sections) : undefined;
  const sectionIds = rules.sections.map((section) => section.id);
  const [activeId, setActiveId] = useState(sectionIds[0] ?? "");
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionsRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef(new Map<string, HTMLElement>());

  const updateEndSpacer = useCallback(() => {
    const scrollEl = scrollRef.current;
    const sectionsEl = sectionsRef.current;
    const spacerEl = spacerRef.current;
    const lastId = sectionIds[sectionIds.length - 1];
    const lastEl = lastId ? sectionRefs.current.get(lastId) : null;
    if (!scrollEl || !sectionsEl || !spacerEl || !lastEl || scrollEl.clientHeight === 0) {
      return;
    }

    const style = getComputedStyle(scrollEl);
    const paddingTop = Number.parseFloat(style.paddingTop) || 0;
    const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;
    const targetMaxScroll = paddingTop + lastEl.offsetTop;
    const maxScrollWithoutSpacer =
      paddingTop + sectionsEl.offsetHeight + paddingBottom - scrollEl.clientHeight;
    const nextSpacer = Math.max(0, Math.ceil(targetMaxScroll - maxScrollWithoutSpacer));

    spacerEl.style.height = `${nextSpacer}px`;
  }, [sectionIds]);

  useLayoutEffect(() => {
    updateEndSpacer();
    const frame = requestAnimationFrame(updateEndSpacer);
    return () => cancelAnimationFrame(frame);
  }, [updateEndSpacer, rules]);

  useEffect(() => {
    let timeout: number | undefined;
    const onResize = () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      timeout = window.setTimeout(updateEndSpacer, 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.clearTimeout(timeout);
    };
  }, [updateEndSpacer]);

  const scrollToSection = useCallback((sectionId: string) => {
    const scrollEl = scrollRef.current;
    const sectionEl = sectionRefs.current.get(sectionId);
    if (!scrollEl || !sectionEl) return;

    const offset = getSiteHeaderScrollOffset(scrollEl);
    const nextScrollTop =
      scrollEl.scrollTop +
      sectionEl.getBoundingClientRect().top -
      scrollEl.getBoundingClientRect().top -
      offset;

    scrollEl.scrollTop = Math.max(0, nextScrollTop);
    setActiveId(sectionId);
    setMobileTocOpen(false);
  }, []);

  const updateActiveSection = useCallback(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || sectionIds.length === 0) return;

    // scrollToSection と同じ基準線（サイトヘッダー分）で「現在の見出し」を決める
    const markerLine =
      scrollEl.getBoundingClientRect().top + getSiteHeaderScrollOffset(scrollEl);
    let nextActive = sectionIds[0];

    for (const id of sectionIds) {
      const element = sectionRefs.current.get(id);
      if (!element) continue;
      if (element.getBoundingClientRect().top <= markerLine + 1) {
        nextActive = id;
      }
    }

    setActiveId((previous) => (previous === nextActive ? previous : nextActive));
  }, [sectionIds]);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    updateActiveSection();
    scrollEl.addEventListener("scroll", updateActiveSection, { passive: true });
    return () => scrollEl.removeEventListener("scroll", updateActiveSection);
  }, [updateActiveSection, rules]);

  const registerSectionRef = useCallback(
    (sectionId: string, element: HTMLElement | null) => {
      if (element) {
        sectionRefs.current.set(sectionId, element);
      } else {
        sectionRefs.current.delete(sectionId);
      }
    },
    []
  );

  const toc = (
    <nav aria-label={en ? "Rule sections" : "ルール目次"}>
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
        {en ? "Contents" : "目次"}
      </p>
      <ul className="space-y-1">
        {rules.sections.map((section) => {
          const isActive = activeId === section.id;
          return (
            <li key={section.id}>
              <button
                type="button"
                onClick={() => scrollToSection(section.id)}
                className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
                  section.level === 3 ? "pl-6" : ""
                } ${
                  isActive
                    ? "bg-accent/15 font-medium text-accent"
                    : "text-fg-muted hover:bg-surface-raised hover:text-white"
                }`}
              >
                {section.title}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  const scrollAreaClass =
    variant === "overlay"
      ? "min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
      : "max-h-[min(70vh,calc(100vh-10rem))] overflow-y-auto overscroll-contain p-4 sm:p-6 lg:max-h-[min(75vh,calc(100vh-12rem))]";

  const layout = (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <aside
        className={`hidden shrink-0 overflow-y-auto border-surface-border p-4 sm:block ${
          variant === "overlay"
            ? "w-56 border-r lg:w-64"
            : "w-52 border-r lg:w-56"
        }`}
      >
        {toc}
      </aside>
      <div ref={scrollRef} className={`min-w-0 flex-1 ${scrollAreaClass}`}>
        <div ref={sectionsRef} className="space-y-10">
          {rules.sections.map((section) => (
            <section
              key={section.id}
              ref={(element) => registerSectionRef(section.id, element)}
              className="scroll-mt-20"
            >
              {section.level === 2 ? (
                <h2 className="mb-4 scroll-mt-20 text-xl font-semibold text-white">
                  {section.title}
                </h2>
              ) : (
                <h3 className="mb-3 scroll-mt-20 text-lg font-semibold text-slate-100">
                  {section.title}
                </h3>
              )}
              <RulesMarkdown content={section.content} />
              {section.id === midSlotAfter ? <div className="mt-8">{midSlot}</div> : null}
            </section>
          ))}
        </div>
        <div ref={spacerRef} aria-hidden />
      </div>
    </div>
  );

  if (variant === "overlay") {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-surface-border px-4 py-3 sm:px-6">
          <h2 className="text-lg font-semibold">{en ? `How to play ${rules.title}` : `${rules.title}のルール`}</h2>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="min-h-9 rounded-lg px-3 text-sm text-fg-muted transition hover:bg-surface-raised hover:text-white"
            >
              {en ? "Close" : "閉じる"}
            </button>
          ) : null}
        </div>

        <div className="border-b border-surface-border px-4 py-2 sm:hidden">
          <button
            type="button"
            onClick={() => setMobileTocOpen((open) => !open)}
            className="flex min-h-10 w-full items-center justify-between rounded-lg bg-surface-raised px-3 text-sm text-slate-300"
            aria-expanded={mobileTocOpen}
          >
            {en ? "Contents" : "目次"}
            <span className="text-slate-500" aria-hidden>{mobileTocOpen ? "▲" : "▼"}</span>
          </button>
          {mobileTocOpen ? <div className="py-3">{toc}</div> : null}
        </div>

        {layout}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 border-b border-surface-border pb-4 sm:hidden">
        <button
          type="button"
          onClick={() => setMobileTocOpen((open) => !open)}
          className="flex min-h-10 w-full items-center justify-between rounded-lg bg-surface-raised px-3 text-sm text-slate-300"
          aria-expanded={mobileTocOpen}
        >
          {en ? "Contents" : "目次"}
          <span className="text-slate-500" aria-hidden>{mobileTocOpen ? "▲" : "▼"}</span>
        </button>
        {mobileTocOpen ? <div className="pt-3">{toc}</div> : null}
      </div>

      {layout}
    </div>
  );
}

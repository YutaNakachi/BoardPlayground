"use client";

import { useEffect, useRef } from "react";

/**
 * 別のタブを見ている間に title が変わったら、タブの題名に出す。戻ってきたら元の題名にする。
 * 見ている間にすでに分かっていたこと（自分の番のままタブを離れた、など）は知らせない。
 */
export function useAttentionTitle(title: string | null): void {
  const knownRef = useRef(title);
  const originalRef = useRef<string | null>(null);

  useEffect(() => {
    const restore = () => {
      if (originalRef.current === null) return;
      document.title = originalRef.current;
      originalRef.current = null;
    };
    const update = () => {
      if (document.visibilityState === "visible") {
        knownRef.current = title;
        restore();
        return;
      }
      if (title === knownRef.current) return;
      knownRef.current = null;
      if (title === null) {
        restore();
        return;
      }
      originalRef.current ??= document.title;
      document.title = title;
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [title]);

  useEffect(
    () => () => {
      if (originalRef.current !== null) document.title = originalRef.current;
    },
    []
  );
}

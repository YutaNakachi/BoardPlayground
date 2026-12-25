"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * サイト内リンク。next/link は画面に入ったリンクをすべて先読みするため、
 * トップを下まで見るだけで 80 回以上の通信になっていた（Cloudflare の無料枠は1日 10 万回）。
 * カーソルを乗せた・押した・フォーカスしたリンクだけを先読みする。
 */
export default function AppLink({ onPointerEnter, onPointerDown, onFocus, ...props }: Omit<ComponentProps<typeof NextLink>, "prefetch">) {
  const [wanted, setWanted] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={wanted ? null : false}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setWanted(true);
        onPointerEnter?.(e);
      }}
      onPointerDown={(e) => {
        setWanted(true);
        onPointerDown?.(e);
      }}
      onFocus={(e) => {
        setWanted(true);
        onFocus?.(e);
      }}
    />
  );
}

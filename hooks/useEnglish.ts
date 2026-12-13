"use client";

import { usePathname } from "next/navigation";

export function useEnglish() {
  const path = usePathname();
  return path === "/en" || path.startsWith("/en/");
}

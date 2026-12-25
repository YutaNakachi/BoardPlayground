"use client";

import { useEnglish } from "@/hooks/useEnglish";
import Link from "@/components/AppLink";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { BACK_TO_HOME_LABEL } from "@/lib/site";

type Props = {
  className?: string;
};

export function PlayCatalogLink({
  className = "text-sm text-fg-muted transition hover:text-white",
}: Props) {
  const en = useEnglish();
  const { exitPlayPage } = usePlayPage();

  return (
    <Link href={en ? "/en" : "/"} className={className} onClick={() => exitPlayPage()}>
      {en ? "← All games" : BACK_TO_HOME_LABEL}
    </Link>
  );
}

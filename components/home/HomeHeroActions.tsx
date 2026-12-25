"use client";

import Link from "@/components/AppLink";
import { useRouter } from "next/navigation";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { requestOpenJoinRoom } from "@/lib/join-room-events";

type Props = {
  /** ランダムに選ぶ対象（掲載中・プレイ可能なゲームの slug） */
  playableSlugs: string[];
  soloHref?: string;
};

function ShuffleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M3 6h2.5c1.7 0 2.7.7 3.6 2l1.8 4c.9 1.3 1.9 2 3.6 2H17M14.5 3.5 17 6l-2.5 2.5M14.5 11.5 17 14l-2.5 2.5M3 14h2.5c.9 0 1.6-.2 2.2-.6M17 6h-2.5c-.9 0-1.6.2-2.2.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HomeHeroActions({ playableSlugs, soloHref }: Props) {
  const router = useRouter();
  const { onlineEnabled } = usePlayStats();

  function playRandom() {
    if (playableSlugs.length === 0) return;
    const slug =
      playableSlugs[Math.floor(Math.random() * playableSlugs.length)];
    router.push(`/play/${slug}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={playRandom}
        disabled={playableSlugs.length === 0}
        className="btn-primary btn-md px-5"
      >
        <ShuffleIcon />
        ランダムに遊ぶ
      </button>
      {soloHref ? (
        <Link href={soloHref} className="btn-secondary btn-md px-5">
          1人で遊ぶ
        </Link>
      ) : null}
      {onlineEnabled ? (
        <button
          type="button"
          onClick={requestOpenJoinRoom}
          className="btn-secondary btn-md px-5"
        >
          部屋に入る
        </button>
      ) : null}
      <Link href="/category" className="btn-secondary btn-md px-5">
        カテゴリから探す
      </Link>
    </div>
  );
}

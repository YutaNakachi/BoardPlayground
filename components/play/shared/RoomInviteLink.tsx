"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { roomInvitePath } from "@/lib/online/room-invite";

const subscribeNoop = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => "";
const getCanShare = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
const getServerCanShare = () => false;

type Props = {
  gameSlug: string;
  code: string;
};

/**
 * 待機画面の招待リンク。コピーの結果はボタンのラベルで示す（行の出し入れで画面がずれない）。
 */
export function RoomInviteLink({ gameSlug, code }: Props) {
  const origin = useSyncExternalStore(subscribeNoop, getOrigin, getServerOrigin);
  const canShare = useSyncExternalStore(subscribeNoop, getCanShare, getServerCanShare);
  const inviteUrl = `${origin}${roomInvitePath(gameSlug, code)}`;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    []
  );

  const flash = useCallback((state: "copied" | "failed") => {
    setCopyState(state);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopyState("idle"), 2000);
  }, []);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      flash("copied");
    } catch {
      // クリップボードが使えないときは選択状態にして手動コピーしてもらう
      inputRef.current?.select();
      flash("failed");
    }
  }, [flash, inviteUrl]);

  const share = useCallback(async () => {
    try {
      await navigator.share({
        title: "ボドパッ！で対戦しよう",
        text: `部屋コード：${code}`,
        url: inviteUrl,
      });
    } catch {
      // キャンセル時は何もしない
    }
  }, [code, inviteUrl]);

  return (
    <div className="mx-auto w-full max-w-sm space-y-2 text-left">
      <label className="block text-sm" htmlFor="room-invite-url">
        <span className="text-slate-400">招待リンク</span>
        <input
          ref={inputRef}
          id="room-invite-url"
          type="text"
          readOnly
          value={inviteUrl}
          onFocus={(e) => e.currentTarget.select()}
          className="mt-1 w-full truncate rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs text-slate-200"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void copy()}
          className="min-h-11 flex-1 rounded-full border border-white/15 px-4 text-sm text-slate-200 hover:bg-white/5"
          aria-live="polite"
        >
          {copyState === "copied"
            ? "コピーしました"
            : copyState === "failed"
              ? "手動でコピーしてください"
              : "リンクをコピー"}
        </button>
        {canShare ? (
          <button
            type="button"
            onClick={() => void share()}
            className="min-h-11 flex-1 rounded-full border border-white/15 px-4 text-sm text-slate-200 hover:bg-white/5"
          >
            共有
          </button>
        ) : null}
      </div>
    </div>
  );
}

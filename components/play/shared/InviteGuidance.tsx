"use client";

import { useEffect, useState } from "react";
import { inviteEvent } from "@/lib/ga4";
import { hasEnglishGame } from "@/lib/i18n";
import type { JoinPreview } from "@/lib/online/join-availability";
import { previewJoin } from "@/lib/online/room-client";
import { canWatchGame, roomWatchPath } from "@/lib/online/room-invite";
import { isOnlineGame } from "@/lib/online/types";

// コード変更・参加失敗時は以前の結果を使わず、最新の空席を確認する。
export function useInvitePreview(code: string, error?: string | null) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    code: string; error?: string | null; version: number; preview: JoinPreview | "missing" | "expired" | null;
  }>();
  const active = code.length === 6;
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = setTimeout(() => {
      controller.abort();
      setResult({ code, error, version, preview: null });
    }, 8000);
    void previewJoin(code, signal).catch(() => null).then(preview => {
      clearTimeout(timeout);
      if (signal.aborted) return;
      setResult({ code, error, version, preview });
      if (typeof preview === "object" && preview?.reason) inviteEvent("invite_blocked", preview.gameSlug, preview.reason);
    });
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [active, code, error, version]);

  const current = active && result?.code === code && result.error === error && result.version === version;
  const preview = current ? result.preview : null;
  return {
    checking: active && !current,
    preview: typeof preview === "string" ? null : preview,
    errorCode: typeof preview === "string" ? preview : null,
    refresh: () => setVersion(v => v + 1),
  };
}

export function InviteGuidance({ code, state, en = false }: {
  code: string; state: ReturnType<typeof useInvitePreview>; en?: boolean;
}) {
  if (state.checking) return <p role="status">{en ? "Checking room…" : "部屋の状態を確認しています…"}</p>;
  if (state.errorCode) {
    return (
      <p role="status" className="text-sm text-fg-muted">
        {state.errorCode === "expired"
          ? (en ? "This room has expired." : "この部屋は有効期限が切れています。")
          : (en ? "Room not found." : "部屋が見つかりません。")}
        {en ? " Ask the host for a new link." : "ホストに新しい招待リンクを送ってもらってください。"}
      </p>
    );
  }
  if (!state.preview?.reason) return null;
  const { gameSlug, reason } = state.preview;
  if (!isOnlineGame(gameSlug)) return null;
  const prefix = en && hasEnglishGame(gameSlug) ? "/en" : "";
  const labels = {
    full: en ? "This room is full." : "この部屋は満員です。",
    playing: en ? "Game in progress." : "この部屋は対局中です。",
    finished: en ? "This game has ended." : "この対局は終了しました。",
  };
  return (
    <div className="space-y-3 text-center">
      <p role="status" className="font-bold text-fg">{labels[reason]}</p>
      <p className="text-sm text-fg-muted">
        {en ? "Already joined? Open the link in the same app or browser you used to join."
          : "参加していた方は、参加したときと同じアプリ・ブラウザでリンクを開いてください。"}
      </p>
      {canWatchGame(gameSlug) && (
        <a className="btn-primary btn-md min-h-11 w-full" href={prefix + roomWatchPath(gameSlug, code) + "#invite-watch-" + reason}>
          {reason === "finished" ? (en ? "View final board" : "終了した盤面を見る")
            : (en ? "Watch this game" : "この対局を観戦する")}
        </a>
      )}
      <a className="btn-secondary btn-md min-h-11 w-full" href={prefix + "/play/" + gameSlug + "?createRoom=1#invite-create-" + reason}>
        {en ? "Create your own room" : "自分で部屋を作る"}
      </a>
      {reason === "full" && (
        <button className="btn-secondary btn-md min-h-11" type="button" onClick={state.refresh}>
          {en ? "Check again" : "空席を確認する"}
        </button>
      )}
    </div>
  );
}

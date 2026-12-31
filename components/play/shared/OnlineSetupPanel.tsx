"use client";

import { useSearchParams } from "next/navigation";
import { InviteGuidance, useInvitePreview } from "./InviteGuidance";
import { englishRoomError } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import type { ReactNode } from "react";
import { useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { getRegisteredGameBySlug } from "@/lib/games";
import {
  PlaySetupCard,
  PlaySetupStack,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import {
  PlayModeLocalMatchTabs,
  type LocalMatchSetupKind,
} from "@/components/play/shared/PlayModeLocalMatchTabs";
import { PlayModeLocalOnlineTabs } from "@/components/play/shared/PlayModeLocalOnlineTabs";
import { RoomCodeInput } from "@/components/play/shared/RoomCodeInput";
import type { PlayMode } from "@/lib/online/types";
import { isOnlineGame } from "@/lib/online/types";
import { usePlayStats } from "@/components/PlayStatsProvider";

type Props = {
  title: string;
  description: string;
  mode: PlayMode;
  onModeChange: (mode: PlayMode) => void;
  onlineSupported: boolean;
  onCreateRoom: (displayName: string) => void;
  onJoinRoom: (code: string, displayName: string) => void;
  onStartLocal: (kind: LocalMatchSetupKind) => void;
  /** ローカル対人/CPU タブの変更（extra の出し分け用） */
  onLocalMatchKindChange?: (kind: LocalMatchSetupKind) => void;
  loading?: boolean;
  error?: string | null;
  /**
   * ローカル開始ボタンの上に表示する追加 UI。
   * 関数のときは対人/CPU タブの `kind` を渡す（CPU 専用 UI の出し分け用）。
   */
  extra?: ReactNode | ((kind: LocalMatchSetupKind) => ReactNode);
  /** オンライン「部屋を作る」選択時の追加 UI */
  createExtra?: ReactNode;
  /** オンライン「部屋に入る」選択時の追加 UI */
  joinExtra?: ReactNode;
  /** URL の ?room= から部屋コードを事前入力 */
  initialJoinCode?: string | null;
};

export function OnlineSetupPanel({
  title,
  description,
  mode,
  onModeChange,
  onlineSupported,
  onCreateRoom,
  onJoinRoom,
  onStartLocal,
  onLocalMatchKindChange,
  loading,
  error,
  extra,
  createExtra,
  joinExtra,
  initialJoinCode,
}: Props) {
  const en = useEnglish();
  const { gameSlug } = usePlayPage();
  const { onlineEnabled, backendLoading } = usePlayStats();
  const onlineCapable = isOnlineGame(gameSlug);
  const onlineAvailable = onlineCapable && onlineEnabled;
  const resolvedOnlineSupported = onlineCapable
    ? onlineAvailable
    : onlineSupported;
  const cpuSupported = getRegisteredGameBySlug(gameSlug)?.cpu ?? false;
  const [localMatchKind, setLocalMatchKind] =
    useState<LocalMatchSetupKind>("pvp");
  const [displayName, setDisplayName] = useState("");
  const [joinCode, setJoinCode] = useState<string | null>(null);
  const params = useSearchParams();
  const [localOverride, setLocalOverride] = useState<string>();
  const [openCreate, setOpenCreate] = useState(params.get("createRoom") === "1");
  const [joinName, setJoinName] = useState("");
  const [action, setAction] = useState<"create" | "join">(initialJoinCode ? "join" : "create");

  const urlJoinPrefill =
    Boolean(initialJoinCode) && localOverride !== initialJoinCode && action !== "create";
  const shownAction = urlJoinPrefill ? "join" : action;
  const shownJoinCode = joinCode ?? initialJoinCode ?? "";
  const displayMode = urlJoinPrefill || openCreate ? "online" : mode;
  const joining = displayMode === "online" && resolvedOnlineSupported && shownAction === "join";
  const invite = useInvitePreview(joining ? shownJoinCode : "", error);
  const showGuidance = invite.checking || !!invite.errorCode || !!invite.preview?.reason;

  const hasOnlineExtraSplit = createExtra !== undefined || joinExtra !== undefined;
  const extraForOnline =
    typeof extra === "function" ? undefined : extra;
  const onlineExtra =
    hasOnlineExtraSplit
      ? shownAction === "create"
        ? createExtra
        : joinExtra
      : extraForOnline;

  const resolvedLocalExtra =
    extra === undefined
      ? null
      : typeof extra === "function"
        ? extra(localMatchKind)
        : extra;

  return (
    <PlaySetupCard title={title} description={description}>
      <PlayModeLocalOnlineTabs
        mode={displayMode === "online" ? "online" : "local"}
        onModeChange={(next) => { setOpenCreate(false); setLocalOverride(next === "local" ? initialJoinCode ?? undefined : undefined); onModeChange(next); }}
        onlineSupported={resolvedOnlineSupported}
        onlineCapable={onlineCapable}
        onlineStatusLoading={backendLoading}
      />

      {displayMode === "local" ? (
        <PlayModeLocalMatchTabs
          kind={localMatchKind}
          onKindChange={(kind) => {
            setLocalMatchKind(kind);
            onLocalMatchKindChange?.(kind);
          }}
          cpuSupported={cpuSupported}
        />
      ) : null}

      {displayMode === "local" && resolvedLocalExtra ? resolvedLocalExtra : null}

      {displayMode === "online" && resolvedOnlineSupported && onlineExtra
        ? onlineExtra
        : null}

      {displayMode === "local" || !resolvedOnlineSupported ? (
        <button
          type="button"
          onClick={() => onStartLocal(localMatchKind)}
          className="btn-game"
        >
          {en ? "Start game" : "ゲーム開始"}
        </button>
      ) : (
        <PlaySetupStack>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => { onModeChange("online"); setAction("create"); }}
              className={setupPillClass(shownAction === "create")}
            >
              {en ? "Create room" : "部屋を作る"}
            </button>
            <button
              type="button"
              onClick={() => setAction("join")}
              className={setupPillClass(shownAction === "join")}
            >
              {en ? "Join room" : "部屋に入る"}
            </button>
          </div>

          {shownAction === "create" ? (
            <form
              className="mx-auto max-w-sm space-y-4 text-left"
              onSubmit={(e) => {
                e.preventDefault();
                onCreateRoom(displayName);
              }}
            >
              <label className="block text-sm" htmlFor="online-create-name">
                <span className="text-slate-400">{en ? "Player name" : "プレイヤー名"}</span>
                <input
                  id="online-create-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={20}
                  required
                  autoComplete="nickname"
                  enterKeyHint="done"
                  className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white"
                />
              </label>
              <button type="submit" disabled={loading} className="btn-game w-full">
                {loading ? (en ? "Creating…" : "作成中…") : (en ? "Create room" : "部屋を作る")}
              </button>
            </form>
          ) : (
            <form
              className="mx-auto max-w-sm space-y-4 text-left"
              onSubmit={(e) => {
                e.preventDefault();
                if (!showGuidance) onJoinRoom(shownJoinCode, joinName);
              }}
            >
              <label className="block text-sm" htmlFor="online-room-code">
                <span className="text-slate-400">{en ? "Room code" : "部屋コード"}</span>
                <RoomCodeInput
                  id="online-room-code"
                  value={shownJoinCode}
                  onChange={setJoinCode}
                  required
                />
              </label>
              {showGuidance ? (
                <InviteGuidance code={shownJoinCode} state={invite} en={en} />
              ) : (
                <>
                  <label className="block text-sm" htmlFor="online-join-name">
                    <span className="text-slate-400">{en ? "Player name" : "プレイヤー名"}</span>
                    <input
                      id="online-join-name"
                      type="text"
                      value={joinName}
                      onChange={(e) => setJoinName(e.target.value)}
                      maxLength={20}
                      required
                      autoComplete="nickname"
                      enterKeyHint="done"
                      className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white"
                    />
                  </label>
                  <button type="submit" disabled={loading} className="btn-game w-full">
                    {loading ? (en ? "Joining…" : "入室中…") : (en ? "Join room" : "部屋に入る")}
                  </button>
                </>
              )}
            </form>
          )}
        </PlaySetupStack>
      )}

      {error && !showGuidance ? <p className="text-sm text-red-300">{en ? englishRoomError(error) : error}</p> : null}
    </PlaySetupCard>
  );
}

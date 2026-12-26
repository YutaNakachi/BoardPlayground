"use client";

import { useEnglish } from "@/hooks/useEnglish";
import {
  SETUP_SEGMENT_GROUP_CLASS,
  setupSegmentClass,
  setupSegmentDisabledClass,
} from "@/components/play/shared/PlaySetupCard";

export type SetupLocalOnlineMode = "local" | "online";

type Props = {
  mode: SetupLocalOnlineMode;
  onModeChange: (mode: SetupLocalOnlineMode) => void;
  onlineSupported: boolean;
  /** 実装としてオンライン対応しているゲーム（未対応ラベルを出さない） */
  onlineCapable?: boolean;
  /** バックエンド判定中は未対応ラベルを出さない */
  onlineStatusLoading?: boolean;
};

export function PlayModeLocalOnlineTabs({
  mode,
  onModeChange,
  onlineSupported,
  onlineCapable = false,
  onlineStatusLoading = false,
}: Props) {
  const en = useEnglish();
  const effectiveMode =
    !onlineSupported && mode === "online" ? "local" : mode;
  const showUnsupportedHint =
    !onlineStatusLoading && !onlineCapable && !onlineSupported;

  return (
    <div className="flex flex-col items-center">
      <div className={SETUP_SEGMENT_GROUP_CLASS}>
        <button
          type="button"
          onClick={() => onModeChange("local")}
          aria-pressed={effectiveMode === "local"}
          className={setupSegmentClass(effectiveMode === "local")}
        >
          {en ? "Local" : "ローカル"}
        </button>
        <button
          type="button"
          disabled={!onlineSupported}
          aria-disabled={!onlineSupported}
          aria-pressed={effectiveMode === "online"}
          title={
            onlineCapable && !onlineSupported
              ? (en ? "Online play is currently unavailable" : "オンライン機能は現在利用できません")
              : onlineSupported
                ? undefined
                : (en ? "Online play is unavailable for this game" : "このゲームはオンライン対戦に対応していません")
          }
          onClick={() => {
            if (onlineSupported) onModeChange("online");
          }}
          className={
            onlineSupported
              ? setupSegmentClass(effectiveMode === "online")
              : setupSegmentDisabledClass()
          }
        >
          {en ? "Online" : "オンライン"}
        </button>
      </div>
      {showUnsupportedHint ? (
        <p className="mt-2 text-center text-xs text-fg-subtle">
          {en ? "Local play only" : "オンライン未対応"}
        </p>
      ) : null}
    </div>
  );
}

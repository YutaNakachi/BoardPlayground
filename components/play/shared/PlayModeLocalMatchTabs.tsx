"use client";

import { useEnglish } from "@/hooks/useEnglish";
import {
  SETUP_SEGMENT_GROUP_CLASS,
  setupSegmentClass,
  setupSegmentDisabledClass,
} from "@/components/play/shared/PlaySetupCard";

export type LocalMatchSetupKind = "pvp" | "cpu";

type Props = {
  kind: LocalMatchSetupKind;
  onKindChange: (kind: LocalMatchSetupKind) => void;
  cpuSupported: boolean;
};

export function PlayModeLocalMatchTabs({
  kind,
  onKindChange,
  cpuSupported,
}: Props) {
  const en = useEnglish();
  const effectiveKind =
    !cpuSupported && kind === "cpu" ? "pvp" : kind;

  return (
    <div className="flex flex-col items-center">
      <div className={SETUP_SEGMENT_GROUP_CLASS}>
        <button
          type="button"
          onClick={() => onKindChange("pvp")}
          aria-pressed={effectiveKind === "pvp"}
          className={setupSegmentClass(effectiveKind === "pvp")}
        >
          {en ? "Two players" : "対人戦"}
        </button>
        <button
          type="button"
          disabled={!cpuSupported}
          aria-disabled={!cpuSupported}
          aria-pressed={effectiveKind === "cpu"}
          title={cpuSupported ? undefined : (en ? "CPU play is unavailable" : "このゲームはCPU対戦に対応していません")}
          onClick={() => {
            if (cpuSupported) onKindChange("cpu");
          }}
          className={
            cpuSupported
              ? setupSegmentClass(effectiveKind === "cpu")
              : setupSegmentDisabledClass()
          }
        >
          {en ? "vs CPU" : "CPU対戦"}
        </button>
      </div>
      {!cpuSupported ? (
        <p className="mt-2 text-center text-xs text-fg-subtle">{en ? "No CPU opponent" : "CPU対戦は未対応"}</p>
      ) : null}
    </div>
  );
}

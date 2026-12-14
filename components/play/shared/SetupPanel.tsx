"use client";

import { useEnglish } from "@/hooks/useEnglish";
import type { ReactNode } from "react";
import { useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { getRegisteredGameBySlug } from "@/lib/games";
import { CpuDifficultyPicker } from "@/components/play/shared/CpuDifficultyPicker";
import {
  LocalCpuHumanSeatPicker,
  resolveHumanSeatPreference,
  type HumanSeatPreference,
} from "@/components/play/shared/LocalCpuHumanSeatPicker";
import { PlaySetupCard, PlaySetupSection, setupPillClass } from "@/components/play/shared/PlaySetupCard";
import type { BinaryPlayer, CpuDifficulty } from "@/lib/play/cpu/types";
import {
  PlayModeLocalMatchTabs,
  type LocalMatchSetupKind,
} from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  PlayModeLocalOnlineTabs,
  type SetupLocalOnlineMode,
} from "@/components/play/shared/PlayModeLocalOnlineTabs";

type Props = {
  title: string;
  description: string;
  playerCount: number;
  onPlayerCount: (n: number) => void;
  onStart: (
    kind: LocalMatchSetupKind,
    cpuDifficulty: CpuDifficulty,
    humanSeat: BinaryPlayer
  ) => void;
  extra?: ReactNode;
  playerOptions?: number[];
  /** オンライン部屋対応（未指定時は false＝オンライン pill はグレーアウト） */
  onlineSupported?: boolean;
};

export function SetupPanel({
  title,
  description,
  playerCount,
  onPlayerCount,
  onStart,
  extra,
  playerOptions = [2, 3, 4],
  onlineSupported = false,
}: Props) {
  const en = useEnglish();
  const { gameSlug } = usePlayPage();
  const cpuSupported = getRegisteredGameBySlug(gameSlug)?.cpu ?? false;
  const showPlayModeTabs = Math.max(...playerOptions) >= 2;
  const [localOnlineMode, setLocalOnlineMode] =
    useState<SetupLocalOnlineMode>("local");
  const [localMatchKind, setLocalMatchKind] =
    useState<LocalMatchSetupKind>("pvp");
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>("normal");
  const [humanSeat, setHumanSeat] = useState<HumanSeatPreference>(0);

  const showLocalMatchTabs =
    showPlayModeTabs && localOnlineMode === "local";
  const showPlayerCountPicker = playerOptions.length > 1;

  return (
    <PlaySetupCard title={title} description={description}>
      {showPlayModeTabs ? (
        <PlayModeLocalOnlineTabs
          mode={localOnlineMode}
          onModeChange={setLocalOnlineMode}
          onlineSupported={onlineSupported}
        />
      ) : null}
      {showLocalMatchTabs ? (
        <PlayModeLocalMatchTabs
          kind={localMatchKind}
          onKindChange={setLocalMatchKind}
          cpuSupported={cpuSupported}
        />
      ) : null}
      {showPlayerCountPicker ? (
        <div className="flex justify-center gap-2">
          {playerOptions.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onPlayerCount(n)}
              className={`min-w-14 px-4 py-2 ${setupPillClass(playerCount === n)}`}
            >
              {n}{en ? " players" : "人"}
            </button>
          ))}
        </div>
      ) : null}
      {extra ?? null}
      {showLocalMatchTabs && localMatchKind === "cpu" ? (
        <>
          <PlaySetupSection label={en ? "CPU difficulty" : "CPUの強さ"}>
            <CpuDifficultyPicker
              value={cpuDifficulty}
              onChange={setCpuDifficulty}
            />
          </PlaySetupSection>
          <LocalCpuHumanSeatPicker
            humanSeat={humanSeat}
            onHumanSeatChange={setHumanSeat}
          />
        </>
      ) : null}
      <button
        type="button"
        onClick={() =>
          onStart(
            localMatchKind,
            cpuDifficulty,
            resolveHumanSeatPreference(humanSeat)
          )
        }
        className="btn-game"
      >
        {en ? "Start game" : "ゲーム開始"}
      </button>
    </PlaySetupCard>
  );
}

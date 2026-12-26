"use client";

import Image from "next/image";
import { useEnglish } from "@/hooks/useEnglish";
import { englishLabel } from "@/lib/i18n/play";
import { useCallback, useEffect, useState } from "react";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OverheatGlass } from "@/components/play/overheat-chicken/OverheatGlass";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import {
  resolveHumanSeatPreference,
  type HumanSeatPreference,
} from "@/components/play/shared/LocalCpuHumanSeatPicker";
import { chooseOverheatMove } from "@/lib/play/overheat-chicken/ai";
import { cpuThinkDelayMs } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { localSeatLabel } from "@/lib/local-seat-label";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  CELL_FOCUS_CLASS,
  PLAY_STACK_CLASS,
} from "@/components/play/shared/board-ui";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import {
  formatSeatLabel,
  formatWinnersWithNames,
  getSeatDisplayName,
} from "@/lib/online/player-labels";
import type { OverheatOnlineState } from "@/lib/online/moves";
import type { PlayMode } from "@/lib/online/types";
import {
  CHIP_LABEL,
  CHIP_SIZES,
  createOverheat,
  endTurn,
  MAX_CHIPS_PER_TURN,
  placeChip,
  type ChipSize,
  type OverheatState,
  type PlayerId,
} from "@/lib/play/overheat-chicken";

type LocalPhase = "setup" | "playing" | "game-over";

const SETUP_DESCRIPTION =
  "漫画『ジョジョの奇妙な冒険』第3部に登場する杯の勝負を、ボドパッ！独自のルールで遊べる非公式版です。縁まで満たした杯に小・中・大のチップを入れ、水を溢れさせた方が負けです。1手番に入れられるのは最大3枚です。入れ終えたら「手番を終える」を押します。";

const SETUP_DESCRIPTION_EN =
  "A manga-inspired cup gamble with our own rules. Drop small, medium or large chips into a brim-full cup. Whoever makes it overflow loses. Drop up to three chips a turn, then press the button to pass.";

const CHIP_LABEL_EN: Record<ChipSize, string> = { s: "Small", m: "Medium", l: "Large" };

function playerLabel(player: PlayerId): string {
  return localSeatLabel(player);
}

export function OverheatChickenGame() {
  const en = useEnglish();
  const { recordLocalPlay, playMode, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("overheat-chicken");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [localState, setLocalState] = useState<OverheatState | null>(null);
  const [difficulty, setDifficulty] = useState<CpuDifficulty>("normal");
  const [seatPreference, setSeatPreference] = useState<HumanSeatPreference>(0);

  const isOnline = online.phase === "playing" || online.phase === "finished";
  const cpu = !isOnline && playMode.mode === "cpu";
  const humanSeat = (playMode.humanSeat ?? 0) as PlayerId;
  const onlineState = isOnline
    ? (online.gameState as OverheatOnlineState | null)
    : null;

  useEffect(() => {
    if (
      online.room?.code &&
      (online.phase === "waiting" || online.phase === "playing")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    }
  }, [online.room?.code, online.phase, setPlayMode]);

  const backToSetup = useCallback(() => {
    online.reset();
    setLocalPhase("setup");
    setLocalState(null);
    setMode("local");
    setPlayMode({ mode: "local" });
  }, [online, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") ||
    online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, backToSetup);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      if (kind === "cpu") {
        // CPU 対戦は先手が席0。「あなたの順番」で人の席を決める
        setPlayMode({ mode: "cpu", humanSeat: resolveHumanSeatPreference(seatPreference) });
        setLocalState(createOverheat(0));
      } else {
        setPlayMode({ mode: "local" });
        const first = resolveFirstPlayerChoice(
          localFirstChoice,
          2
        ) as PlayerId;
        setLocalState(createOverheat(first));
      }
      setLocalPhase("playing");
    },
    [localFirstChoice, seatPreference, recordLocalPlay, setPlayMode]
  );

  // CPU の手番。見るのは水位（入れたチップから数えられる）と、この手番の枚数だけ
  const cpuTurn =
    cpu &&
    localPhase === "playing" &&
    localState !== null &&
    localState.winner === null &&
    localState.current !== humanSeat;
  useEffect(() => {
    if (!cpuTurn || !localState) return;
    const timer = window.setTimeout(() => {
      const move = chooseOverheatMove(
        { fill: localState.fill, placed: localState.placed },
        difficulty
      );
      if (!move) return;
      const next = move.kind === "end" ? endTurn(localState) : placeChip(localState, move.size);
      if (!next) return;
      setLocalState(next);
      if (next.winner !== null) setLocalPhase("game-over");
    }, cpuThinkDelayMs(difficulty) + (localState.placed === 0 ? 350 : 150));
    return () => window.clearTimeout(timer);
  }, [cpuTurn, localState, difficulty]);

  const place = useCallback(
    (size: ChipSize) => {
      if (isOnline) {
        if (!online.isMyTurn || onlineState?.phase !== "playing") return;
        void online.handleMove({ type: "overheat-place", size });
        return;
      }
      if (!localState || localPhase !== "playing") return;
      if (cpu && localState.current !== humanSeat) return;
      const next = placeChip(localState, size);
      if (!next) return;
      setLocalState(next);
      if (next.winner !== null) setLocalPhase("game-over");
    },
    [isOnline, online, onlineState?.phase, localPhase, localState, cpu, humanSeat]
  );

  const finishTurn = useCallback(() => {
    if (isOnline) {
      if (!online.isMyTurn || onlineState?.phase !== "playing") return;
      void online.handleMove({ type: "overheat-end" });
      return;
    }
    if (!localState || localPhase !== "playing") return;
    if (cpu && localState.current !== humanSeat) return;
    const next = endTurn(localState);
    if (!next) return;
    setLocalState(next);
  }, [isOnline, online, onlineState?.phase, localPhase, localState, cpu, humanSeat]);

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart({ firstPlayer })}
        canStart={online.players.length >= 2}
        extra={
          <OnlineFirstPlayerPicker
            players={online.players}
            value={firstPlayer}
            onChange={online.isHost ? onFirstPlayerChange : undefined}
            readOnly={!online.isHost}
          />
        }
      />
    );
  }

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title={en ? "One Chip Too Many" : "オーバーヒート・チキンレース"}
        description={en ? SETUP_DESCRIPTION_EN : SETUP_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) =>
          kind === "cpu" ? (
            <LocalCpuSetupExtra
              kind={kind}
              difficulty={difficulty}
              onDifficultyChange={setDifficulty}
              humanSeat={seatPreference}
              onHumanSeatChange={setSeatPreference}
            />
          ) : (
            <LocalFirstPlayerPicker
              value={localFirstChoice}
              onChange={setLocalFirstChoice}
            />
          )
        }
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
      />
    );
  }

  const state = isOnline ? onlineState : localState;
  if (!state) return null;

  const over = isOnline
    ? state.winner !== null
    : localPhase === "game-over" && state.winner !== null;
  const myTurn = isOnline ? online.isMyTurn : cpu ? state.current === humanSeat : true;
  const seatName = (seat: PlayerId) =>
    isOnline
      ? getSeatDisplayName(online.players, seat)
      : cpu
        ? seat === humanSeat ? (en ? "You" : "あなた") : "CPU"
        : en ? englishLabel(playerLabel(seat)) : playerLabel(seat);
  const glassLabel = over
    ? (en ? "Cup. The water has overflowed." : "杯。水が溢れています。")
    : (en ? "Cup. Chips are being dropped in." : "杯。チップを入れています。");
  const action = !myTurn
    ? cpu ? (en ? "CPU is dropping chips…" : "CPUがチップを入れています") : (en ? "Opponent’s turn" : "相手の手番です")
    : state.placed <= 0
      ? (en ? "Choose a chip size." : "チップの大きさを選んでください。")
      : state.placed >= MAX_CHIPS_PER_TURN
        ? (en ? "End your turn." : "手番を終えてください。")
        : (en ? "Add another chip or end your turn." : "続けて入れるか、手番を終えてください。");
  const turnLabel = isOnline
    ? formatSeatLabel(online.players, state.current)
    : seatName(state.current);
  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    backToSetup
  );

  return (
    <div className={PLAY_STACK_CLASS}>
      {over && state.winner !== null ? (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={[state.winner]}
          winnersLabel={
            isOnline
              ? formatWinnersWithNames(online.players, [state.winner])
              : cpu
                ? seatName(state.winner)
                : undefined
          }
          {...replayProps}
          replayExtra={
            isOnline && online.isHost ? (
              <OnlineFirstPlayerPicker
                players={online.players}
                value={firstPlayer}
                onChange={onFirstPlayerChange}
              />
            ) : undefined
          }
          details={
            <p className="text-sm text-fg-muted">
              {en ? "The cup overflowed. Whoever spilled it loses." : "水が溢れました。溢れさせた側の負けです。"}
            </p>
          }
        />
      ) : null}

      {!over ? (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : cpu ? myTurn : undefined}
          playerIndex={state.current}
          playerLabel={turnLabel}
          action={action}
        />
      ) : null}

      <div className="mx-auto flex max-w-md flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-fg-muted">
        {([0, 1] as const).map((seat) => (
          <span
            key={seat}
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 transition-colors motion-reduce:transition-none ${
              !over && state.current === seat ? `${getPlayerTurnStyle(seat).surface} text-fg` : ""
            }`}
          >
            <span
              className={`h-3 w-3 rounded-full ${getPlayerTurnStyle(seat).piece} ${getPlayerTurnStyle(seat).pieceGradient}`}
              aria-hidden
            />
            {seatName(seat)}
          </span>
        ))}
      </div>

      <div data-board>
        <OverheatGlass state={state} label={glassLabel} />
      </div>

      {!over ? (
        <div className="flex flex-wrap items-end justify-center gap-3">
          {CHIP_SIZES.map((size) => {
            const px = size === "s" ? 46 : size === "m" ? 60 : 76;
            return (
              <button
                key={size}
                type="button"
                aria-label={en ? `${CHIP_LABEL_EN[size]} chip` : `${CHIP_LABEL[size]}のチップ`}
                disabled={!myTurn || state.placed >= MAX_CHIPS_PER_TURN}
                onClick={() => place(size)}
                className={`rounded-full p-0.5 transition duration-150 enabled:hover:-translate-y-1 enabled:hover:drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)] enabled:active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none motion-reduce:enabled:hover:translate-y-0 ${CELL_FOCUS_CLASS}`}
              >
                <Image
                  src={`/games/overheat-chicken/chip-${state.current}.png`}
                  alt=""
                  width={px}
                  height={px}
                  loading="eager"
                  draggable={false}
                  className="pointer-events-none block select-none"
                />
              </button>
            );
          })}
          <button
            type="button"
            disabled={!myTurn || state.placed < 1}
            onClick={finishTurn}
            className="btn-secondary min-h-12 min-w-[7.5rem] rounded-full px-5 text-base font-bold"
          >
            {en ? "End turn" : "手番を終える"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

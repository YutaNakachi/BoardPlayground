"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnglish } from "@/hooks/useEnglish";
import { englishLabel } from "@/lib/i18n/play";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import { LocalCpuSetupExtra } from "@/components/play/shared/LocalCpuSetupExtra";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  CELL_FOCUS_CLASS,
  PIECE_IN_CLASS,
  PIECE_TRANSITION_CLASS,
  PLAY_STACK_CLASS,
  boardFrameClass,
} from "@/components/play/shared/board-ui";
import { useLastPlaced } from "@/components/play/shared/useLastPlaced";
import {
  MorrisFxLayer,
  MorrisMillGlow,
  isMorrisFxTarget,
  useMorrisFx,
} from "@/components/play/nine-mens-morris/MorrisFx";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import type { NineMensMorrisOnlineState } from "@/lib/online/moves";
import { toMorrisCore } from "@/lib/online/move-adapters/nine-mens-morris";
import { getSeatDisplayName } from "@/lib/online/player-labels";
import {
  playSeatLabel,
  playWinnersLabel,
  localSeatLabel,
} from "@/lib/local-seat-label";
import type { PlayMode } from "@/lib/online/types";
import {
  useCpuTurnScheduler,
  useLocalCpuMatch,
  useStateRef,
  localCpuTurnLabel,
} from "@/hooks/useLocalCpuMatch";
import {
  applyMorrisCpuAction,
  chooseMorrisMove,
  type MorrisCpuAction,
} from "@/lib/play/ai/nine-mens-morris";
import { playerPieceClasses } from "@/lib/player-colors";
import {
  clickMorris,
  initialMorrisState,
  MORRIS_LINES,
  MORRIS_XY,
  morrisIsFlying,
  morrisLegalDestinations,
  morrisRemovable,
  type MorrisState,
  type Player,
} from "@/lib/play/nine-mens-morris";
import { playSfx, usePieceMoveSfx, useSfxOnChange } from "@/hooks/useSfx";

type Phase = "setup" | "playing";

const isEmptyPoint = (owner: MorrisState["board"][number]) => owner === null;

const MORRIS_NOTICE_EN: Record<string, string> = {
  相手の駒が2個以下になりました: "Down to two pieces.",
  動ける駒がありません: "No legal moves.",
  "3つ並んだので、相手の駒を1つ外してください": "Three in a row! Remove one opposing piece.",
};

export function NineMensMorrisGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("nine-mens-morris");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [phase, setPhase] = useState<Phase>("setup");
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [state, setState] = useState<MorrisState>(initialMorrisState);

  const isOnlinePlay =
    online.phase === "playing" || online.phase === "finished";
  const isOnline = isOnlinePlay;
  const onlineState = online.gameState as NineMensMorrisOnlineState | null;

  const {
    matchKind,
    cpuDifficulty,
    setCpuDifficulty,
    humanTurn,
    cpuThinking,
    cpuSeat,
    prepareLocalStart,
    humanSeat,
    humanSeatPreference,
    setHumanSeatPreference,
  } = useLocalCpuMatch({
    mode,
    setPlayMode,
    isOnline: isOnlinePlay,
    localActive: phase === "playing" || isOnlinePlay,
    gameOver:
      isOnline && onlineState
        ? onlineState.phase === "game-over"
        : state.over,
    turnPlayer:
      isOnline && onlineState ? onlineState.current : state.current,
  });

  const localSnapshotRef = useStateRef(state);

  useEffect(() => {
    if (
      online.room?.code &&
      (online.phase === "waiting" || online.phase === "playing")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    }
  }, [online.room?.code, online.phase, setPlayMode]);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      prepareLocalStart(kind);
      const starter =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : 0;
      setState({ ...initialMorrisState(), current: starter });
      setPhase("playing");
    },
    [localFirstChoice, recordLocalPlay, prepareLocalStart]
  );

  const coreState = useMemo((): MorrisState => {
    if (isOnline && onlineState) return toMorrisCore(onlineState);
    return state;
  }, [isOnline, onlineState, state]);

  const activePhase =
    isOnline && onlineState
      ? onlineState.phase
      : state.over
        ? "game-over"
        : phase === "playing"
          ? "playing"
          : "setup";

  const applyCpuMorris = useCallback(
    (snapshot: MorrisState, action: MorrisCpuAction) => {
      if (phase !== "playing" || snapshot.over) return;
      setState(applyMorrisCpuAction({ ...snapshot, selected: null }, action));
    },
    [phase]
  );

  useCpuTurnScheduler({
    enabled: cpuThinking,
    difficulty: cpuDifficulty,
    state,
    stateRef: localSnapshotRef,
    chooseMove: (snapshot, difficulty) =>
      chooseMorrisMove(snapshot, difficulty, cpuSeat),
    applyMove: applyCpuMorris,
    canActOnSnapshot: (snapshot) =>
      !snapshot.over && snapshot.current === cpuSeat,
  });

  const dests = useMemo(() => {
    if (coreState.selected == null || coreState.removing) return [];
    return morrisLegalDestinations(coreState, coreState.selected);
  }, [coreState]);

  const removable = useMemo(() => {
    if (!coreState.removing) return [];
    const opponent = coreState.current === 0 ? 1 : 0;
    return morrisRemovable(coreState.board, opponent);
  }, [coreState]);

  const onPoint = useCallback(
    (index: number) => {
      if (activePhase !== "playing") return;
      if (isOnline) {
        if (!online.isMyTurn) return;
        void online.handleMove({ type: "nine-mens-morris", point: index });
        return;
      }
      if (phase !== "playing" || state.over || !humanTurn || cpuThinking) return;
      setState((prev) => clickMorris(prev, index));
    },
    [
      activePhase,
      isOnline,
      online,
      phase,
      state.over,
      humanTurn,
      cpuThinking,
    ]
  );

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setPhase("setup");
    setMode("local");
    setState(initialMorrisState());
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (phase === "setup" && online.phase === "idle") || online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  const lastPlaced = useLastPlaced(coreState.board, isEmptyPoint);
  const activeWinners =
    activePhase === "game-over" && coreState.winners.length > 0
      ? coreState.winners
      : null;
  const { fx, finale } = useMorrisFx(
    coreState.board,
    activeWinners
  );
  usePieceMoveSfx(coreState.board, {
    place: "stone-place",
    slide: "slide",
    landDelayMs: fx?.kind === "move" ? 300 : 0,
  });
  useSfxOnChange(fx?.id ?? null, () => {
    if (fx && fx.mills.length > 0)
      playSfx("reveal", { delayMs: fx.kind === "move" ? 380 : 120 });
  });

  const roomPlayers = isOnline ? online.players : [];

  if (shouldShowOnlineRoomGate(online)) {
    return (
      <OnlineRoomGate
        online={online}
        onStart={() => online.handleStart({ firstPlayer })}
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

  if (phase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title={en ? "Nine Men's Morris" : "ナイン・メンズ・モリス"}
        description={en ? "Place your nine pieces on the points, then slide them to form a row of three. Each row of three removes one opposing piece." : "駒を9個ずつ交互に置き、置き終えたら隣の点へ動かします。一直線に3つ並べるたびに相手の駒を1つ外します。"}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        extra={(kind) =>
          kind === "pvp" ? (
            <LocalFirstPlayerPicker
              value={localFirstChoice}
              onChange={setLocalFirstChoice}
            />
          ) : (
            <LocalCpuSetupExtra
              kind={kind}
              difficulty={cpuDifficulty}
              onDifficultyChange={setCpuDifficulty}
              humanSeat={humanSeatPreference}
              onHumanSeatChange={setHumanSeatPreference}
            />
          )
        }
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
      />
    );
  }

  const isGameOver = activePhase === "game-over" && activeWinners !== null;
  const winners = isGameOver ? activeWinners : null;
  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  const placing =
    isOnline && onlineState
      ? onlineState.step === "place"
      : coreState.toPlace[coreState.current] > 0;
  const removing =
    isOnline && onlineState
      ? onlineState.step === "remove"
      : coreState.removing;
  const flying = morrisIsFlying(coreState, coreState.current);
  const right = en
    ? removing
      ? "Remove an opposing piece"
      : placing
        ? "Place on an empty point"
        : flying
          ? "Fly to any empty point"
          : "Move a piece to make three in a row"
    : removing
    ? "相手の駒を外す"
    : placing
      ? "空いている点に置く"
      : flying
        ? "飛行（空いている点へ）"
        : "駒を動かして3つ並べる";

  const rawNotice = isOnline && onlineState ? onlineState.notice : state.notice;
  const activeNotice = en && rawNotice ? MORRIS_NOTICE_EN[rawNotice] ?? rawNotice : rawNotice;

  const seatLabel = (seat: Player) =>
    en && !isOnline
      ? englishLabel(playSeatLabel(isOnline, roomPlayers, seat))
      : playSeatLabel(isOnline, roomPlayers, seat);
  const losingPlayer: Player = winners?.[0] === 0 ? 1 : 0;

  return (
    <div className={PLAY_STACK_CLASS}>
      {isGameOver && winners && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={winners}
          winnersLabel={playWinnersLabel(isOnline, roomPlayers, winners)}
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
            <p className="text-fg-muted">
              {winners.length === 1
                ? coreState.board.filter((piece) => piece === losingPlayer).length < 3
                  ? en
                    ? `${seatLabel(losingPlayer)} is down to two pieces.`
                    : `${seatLabel(losingPlayer)}の駒が2個以下になりました。`
                  : en
                    ? `${seatLabel(losingPlayer)} has no legal moves.`
                    : `${seatLabel(losingPlayer)}の動ける駒がなくなりました。`
                : activeNotice}
            </p>
          }
        />
      )}

      {!isGameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={coreState.current}
          playerLabel={localCpuTurnLabel(
            matchKind,
            coreState.current,
            humanSeat,
            seatLabel(coreState.current)
          )}
          action={
            cpuThinking
              ? (en ? "CPU thinking…" : "CPUの手番…")
              : isOnline && !online.isMyTurn
                ? (en ? "Waiting for opponent" : "相手の手番です")
                : right
          }
          notice={activeNotice ?? undefined}
        />
      )}

      <div
        data-board
        className={boardFrameClass("wood", "w-full max-w-md p-3 sm:p-4")}
      >
        <div className="relative aspect-square w-full">
          <svg
            viewBox="0 0 300 300"
            className="h-full w-full text-board-ink/80"
            aria-hidden
          >
            {MORRIS_LINES.map(([a, b], i) => (
              <line
                key={i}
                x1={MORRIS_XY[a][0]}
                y1={MORRIS_XY[a][1]}
                x2={MORRIS_XY[b][0]}
                y2={MORRIS_XY[b][1]}
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
            ))}
          </svg>
          <MorrisMillGlow fx={fx} />
          {MORRIS_XY.map(([x, y], index) => {
            const owner = coreState.board[index];
            const isDest = dests.includes(index);
            const canRemove = removable.includes(index);
            const selected = coreState.selected === index;
            const isLast = lastPlaced.has(index);
            const animating = isMorrisFxTarget(fx, index);
            const ownerName =
              owner === 0 || owner === 1
                ? getSeatDisplayName(roomPlayers, owner)
                : null;
            return (
              <button
                key={index}
                type="button"
                onClick={() => onPoint(index)}
                style={{
                  left: `${(x / 300) * 100}%`,
                  top: `${(y / 300) * 100}%`,
                }}
                className={`absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full sm:h-10 sm:w-10 ${CELL_FOCUS_CLASS} ${
                  selected
                    ? "ring-2 ring-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.6)]"
                    : ""
                } ${isDest ? "ring-2 ring-lime-300" : ""} ${
                  canRemove
                    ? "ring-2 ring-red-400 shadow-[0_0_12px_rgba(248,113,113,0.6)]"
                    : ""
                } ${isLast && !selected && !isDest && !canRemove ? "ring-2 ring-amber-100/70" : ""}`}
                aria-label={
                  en
                    ? owner === 0 || owner === 1
                      ? `${englishLabel(ownerName ?? localSeatLabel(owner))} piece${canRemove ? ", can be removed" : ""}${isLast ? ", last move" : ""}`
                      : isDest
                        ? "Destination"
                        : "Empty point"
                    : owner === 0
                    ? `${ownerName ?? localSeatLabel(0)}の駒${canRemove ? "（取れる）" : ""}${isLast ? "（直前の一手）" : ""}`
                    : owner === 1
                      ? `${ownerName ?? localSeatLabel(1)}の駒${canRemove ? "（取れる）" : ""}${isLast ? "（直前の一手）" : ""}`
                      : isDest
                        ? "移動先"
                        : "空いている点"
                }
              >
                <span
                  className={`flex items-center justify-center rounded-full ${PIECE_TRANSITION_CLASS} ${
                    owner === null
                      ? isDest
                        ? "h-4 w-4 bg-lime-300/90 shadow-[0_0_0_2px_rgba(0,0,0,0.35)] sm:h-5 sm:w-5"
                        : "h-3 w-3 bg-board-ink/80 ring-1 ring-board-kaya/30 sm:h-3.5 sm:w-3.5"
                      : `h-7 w-7 sm:h-8 sm:w-8 ${playerPieceClasses(owner)} ${isLast && !fx ? PIECE_IN_CLASS : ""} ${animating ? "opacity-0" : ""} ${selected ? "scale-110" : ""}`
                  }`}
                />
              </button>
            );
          })}
          <MorrisFxLayer fx={fx} finale={finale} />
        </div>
      </div>
    </div>
  );
}

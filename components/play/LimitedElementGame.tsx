"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { OnlineRoomGate, shouldShowOnlineRoomGate } from "@/components/play/shared/OnlineRoomGate";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import { PlayModeLocalOnlineTabs } from "@/components/play/shared/PlayModeLocalOnlineTabs";
import { LimitedElementOnlineMatch } from "@/components/play/limited-element/LimitedElementOnlineMatch";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { LimitedElementBoard } from "@/components/play/limited-element/LimitedElementBoard";
import {
  LE_FLIP_MS,
  LE_REVEAL_TOTAL_MS,
  LE_RESULT_MS,
  LE_STAR_MS,
  LE_TURN_HALF_MS,
} from "@/components/play/limited-element/limitedElementFx";
import { ElementCard, ElementHandFan } from "@/components/play/limited-element/ElementCard";
import "@/components/play/limited-element/limited-element.css";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { HandoffGate } from "@/components/play/shared/HandoffGate";
import {
  PlayModeLocalMatchTabs,
  type LocalMatchSetupKind,
} from "@/components/play/shared/PlayModeLocalMatchTabs";
import {
  PlaySetupCard,
  PlaySetupSection,
  setupPillClass,
} from "@/components/play/shared/PlaySetupCard";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { playSfx } from "@/hooks/useSfx";
import { cpuThinkDelayMs } from "@/lib/play/cpu/difficulty";
import {
  buildCpuView,
  chooseMove,
  type LimitedCpuDifficulty,
} from "@/lib/play/limited-element/ai";
import { playerDisplayName } from "@/lib/play/limited-element/labels";
import {
  applyReveal,
  commitPlay,
  createLimitedElement,
  getPublicBoard,
  isHumanInActivePair,
  legalKindsForSeat,
} from "@/lib/play/limited-element/state";
import type {
  ElementKind,
  LimitedElementMode,
  LimitedElementState,
  PlayerId,
} from "@/lib/play/limited-element/types";

type Phase = "setup" | "handoff" | "playing" | "game-over";

const GAME_DESCRIPTION =
  "漫画『賭博黙示録カイジ』に登場する限定ジャンケンをもとにしたカード勝負。グー・チョキ・パーを4枚ずつと星3つで戦い、相手の星を奪う。";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function LimitedElementGame() {
  const { playMode, recordLocalPlay, setPlayMode } = usePlayPage();
  const online = useOnlineRoom("limited-element");
  const { onlineEnabled, backendLoading } = usePlayStats();
  const onlineActive = online.phase !== "idle";

  const [phase, setPhase] = useState<Phase>("setup");
  const [gameMode, setGameMode] = useState<LimitedElementMode>("duel");
  const [setupKind, setSetupKind] = useState<LocalMatchSetupKind>("pvp");
  const [cpuDifficulty, setCpuDifficulty] =
    useState<LimitedCpuDifficulty>("normal");
  const [humanSeat] = useState<PlayerId>(0);
  const [state, setState] = useState<LimitedElementState | null>(null);
  const [picked, setPicked] = useState<ElementKind | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [settled, setSettled] = useState(false);
  const [handoffSeat, setHandoffSeat] = useState<PlayerId>(0);
  /** 公開演出中は解決前のスナップショットを盤に出す */
  const [showcase, setShowcase] = useState<LimitedElementState | null>(null);

  const stateRef = useRef(state);
  const busyRef = useRef(false);
  const revealGen = useRef(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const isCpuMatch =
    gameMode === "table" || (gameMode === "duel" && setupKind === "cpu");

  const seatLabel = useCallback(
    (seat: PlayerId) =>
      playerDisplayName(seat, gameMode, {
        humanSeat,
        isCpuMatch: gameMode === "duel" && setupKind === "cpu",
      }),
    [gameMode, humanSeat, setupKind]
  );

  const resetToSetup = useCallback(() => {
    revealGen.current += 1;
    busyRef.current = false;
    setPhase("setup");
    setState(null);
    setPicked(null);
    setRevealing(false);
    setRevealed(false);
    setSettled(false);
    setShowcase(null);
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);

  usePlaySetupNavigation(onlineActive || phase === "setup", resetToSetup);

  useEffect(() => {
    if (online.room?.code) setPlayMode({ mode: "online", roomCode: online.room.code });
    else if (online.joinCodeFromUrl) setPlayMode({ mode: "online" });
  }, [online.room?.code, online.joinCodeFromUrl, setPlayMode]);

  const startGame = useCallback(() => {
    recordLocalPlay();
    const next = createLimitedElement(gameMode);
    setState(next);
    setPicked(null);
    setRevealing(false);
    setRevealed(false);
    setSettled(false);
    setShowcase(null);
    busyRef.current = false;
    revealGen.current += 1;

    if (gameMode === "duel" && setupKind === "cpu") {
      setPlayMode({ mode: "cpu", humanSeat });
    } else if (gameMode === "table") {
      setPlayMode({ mode: "cpu", humanSeat: 0 });
    } else {
      setPlayMode({ mode: "local" });
    }

    if (gameMode === "duel" && setupKind === "pvp") {
      setHandoffSeat(0);
      setPhase("handoff");
    } else {
      setPhase("playing");
    }
  }, [gameMode, setupKind, humanSeat, recordLocalPlay, setPlayMode]);

  const runRevealSequence = useCallback(
    (snapshot: LimitedElementState) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const gen = ++revealGen.current;
      // 乱数を含む進行は1回だけ解決し、演出のあいだ使い回す
      const resolved = applyReveal(snapshot);
      setShowcase(snapshot);
      setRevealing(true);
      setRevealed(false);
      setSettled(false);
      const reduced = prefersReducedMotion();
      const flipWait = reduced ? 0 : LE_FLIP_MS;
      const resultWait = reduced ? 0 : LE_RESULT_MS;
      const totalWait = reduced ? 850 : LE_REVEAL_TOTAL_MS;

      window.setTimeout(() => {
        if (revealGen.current !== gen) return;
        setRevealed(true);
        playSfx("card-flip");
        playSfx("reveal", { delayMs: reduced ? 0 : 80 });
      }, flipWait);

      window.setTimeout(() => {
        if (revealGen.current !== gen) return;
        setSettled(true);
        if (resolved.lastReveal?.winner != null) {
          const humanWon = resolved.lastReveal.winner === humanSeat;
          playSfx(humanWon ? "win" : "lose", { volume: 0.7 });
        }
        setShowcase({
          ...snapshot,
          players: resolved.players,
          lastReveal: resolved.lastReveal,
        });
      }, flipWait + resultWait);

      window.setTimeout(() => {
        if (revealGen.current !== gen) return;
        setState(resolved);
        stateRef.current = resolved;
        setShowcase(null);
        setRevealing(false);
        setRevealed(false);
        setSettled(false);
        setPicked(null);
        busyRef.current = false;
        if (resolved.phase === "game-over") {
          setPhase("game-over");
          return;
        }
        if (
          gameMode === "duel" &&
          setupKind === "pvp" &&
          resolved.selectingSeat !== null
        ) {
          setHandoffSeat(resolved.selectingSeat);
          setPhase("handoff");
        }
      }, totalWait);
    },
    [gameMode, setupKind, humanSeat]
  );

  const applyCommit = useCallback(
    (seat: PlayerId, kind: ElementKind) => {
      const current = stateRef.current;
      if (!current || current.phase !== "selecting" || busyRef.current) return;
      const next = commitPlay(current, seat, kind);
      if (!next) {
        playSfx("error");
        return;
      }
      playSfx("card-pick");
      setState(next);
      stateRef.current = next;
      setPicked(null);

      if (next.phase === "revealing") {
        runRevealSequence(next);
        return;
      }

      if (
        gameMode === "duel" &&
        setupKind === "pvp" &&
        next.selectingSeat !== null
      ) {
        setHandoffSeat(next.selectingSeat);
        setPhase("handoff");
      }
    },
    [gameMode, setupKind, runRevealSequence]
  );

  // CPU / テーブル自動進行
  useEffect(() => {
    if (phase !== "playing" || !state || state.phase !== "selecting") return;
    if (busyRef.current || revealing) return;
    if (!state.activePair || state.selectingSeat === null) return;
    if (gameMode === "duel" && setupKind === "pvp") return;

    const seat = state.selectingSeat;
    if (seat === humanSeat) return;

    const delay = cpuThinkDelayMs(cpuDifficulty);
    const timer = window.setTimeout(() => {
      const snap = stateRef.current;
      if (!snap || snap.phase !== "selecting" || snap.selectingSeat !== seat) {
        return;
      }
      const view = buildCpuView(snap, seat);
      if (!view) return;
      const move = chooseMove(view, cpuDifficulty);
      if (!move) return;
      applyCommit(seat, move);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    phase,
    state,
    revealing,
    gameMode,
    setupKind,
    cpuDifficulty,
    humanSeat,
    applyCommit,
  ]);

  const handleConfirm = useCallback(() => {
    if (!state || picked === null || state.selectingSeat === null) return;
    applyCommit(state.selectingSeat, picked);
  }, [state, picked, applyCommit]);

  const displayState = showcase ?? state;
  const board = useMemo(
    () => (displayState ? getPublicBoard(displayState) : null),
    [displayState]
  );

  if (shouldShowOnlineRoomGate(online)) {
    return <OnlineRoomGate online={online} onStart={() => online.handleStart()} />;
  }

  if (online.phase === "playing" || online.phase === "finished") {
    if (!online.gameState || !("totals" in online.gameState) ||
        (online.mySeat !== 0 && online.mySeat !== 1)) return null;
    return <LimitedElementOnlineMatch key={online.room?.roundId} online={online} state={online.gameState} seat={online.mySeat} />;
  }

  if (phase === "setup" && onlineEnabled && playMode.mode === "online") {
    return (
      <OnlineSetupPanel
        title="限定ジャンケン"
        description={GAME_DESCRIPTION}
        mode="online"
        onModeChange={(mode) => setPlayMode({ mode })}
        onlineSupported
        onCreateRoom={online.handleCreate}
        onJoinRoom={online.handleJoin}
        onStartLocal={startGame}
        initialJoinCode={online.joinCodeFromUrl}
        loading={online.loading}
        error={online.error}
      />
    );
  }

  if (phase === "setup") {
    return (
      <PlaySetupCard title="限定ジャンケン" description={GAME_DESCRIPTION}>
        <PlayModeLocalOnlineTabs mode="local" onModeChange={(mode) => setPlayMode({ mode })} onlineSupported={onlineEnabled} onlineCapable onlineStatusLoading={backendLoading} />
        <div className="le-setup-preview" aria-hidden="true">
          <div><ElementCard kind="rock" /></div>
          <div><ElementCard kind="scissors" /></div>
          <div><ElementCard kind="paper" /></div>
        </div>
        <PlaySetupSection label="モード">
          <div className="flex flex-wrap justify-center gap-2">
            {(
              [
                ["duel", "2人対戦"],
                ["table", "テーブル（4人）"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={setupPillClass(gameMode === value)}
                onClick={() => setGameMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </PlaySetupSection>

        {gameMode === "duel" ? (
          <PlayModeLocalMatchTabs
            kind={setupKind}
            onKindChange={setSetupKind}
            cpuSupported
          />
        ) : (
          <p className="text-center text-xs text-fg-subtle">
            あなた＋CPU3人でプレイします
          </p>
        )}

        {(gameMode === "table" || setupKind === "cpu") && (
          <PlaySetupSection label="CPUの強さ">
            <div className="flex justify-center gap-2">
              {(
                [
                  ["easy", "弱"],
                  ["normal", "普通"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={setupPillClass(cpuDifficulty === value)}
                  onClick={() => setCpuDifficulty(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </PlaySetupSection>
        )}

        <button type="button" className="btn-primary btn-lg" onClick={startGame}>
          ゲーム開始
        </button>
      </PlaySetupCard>
    );
  }

  if (phase === "handoff" && state) {
    return (
      <HandoffGate
        eyebrow={`勝負 ${state.round}/${state.maxRounds} · 星 ${state.players[0]?.stars ?? 0}–${state.players[1]?.stars ?? 0}`}
        title={`${seatLabel(handoffSeat)}の番です`}
        description="端末を渡したら、手札を見る準備ができてから開始してください。相手の選択は公開まで見えません。"
        onContinue={() => setPhase("playing")}
        continueLabel="手札を見る"
      />
    );
  }

  if (!state || !displayState || !board) return null;

  const isGameOver = phase === "game-over" || state.phase === "game-over";
  const selecting = state.selectingSeat;
  const humanTurn =
    !isGameOver &&
    !revealing &&
    selecting !== null &&
    ((gameMode === "duel" && setupKind === "pvp") || selecting === humanSeat);

  const legal =
    humanTurn && selecting !== null ? legalKindsForSeat(state, selecting) : [];

  let stats = "";
  let action = "";
  let notice: string | undefined;
  let bannerSeat: PlayerId = selecting ?? humanSeat;
  let bannerLabel = seatLabel(bannerSeat);

  if (isGameOver) {
    stats =
      state.mode === "duel"
        ? `最終星 ${state.players[0]?.stars ?? 0} – ${state.players[1]?.stars ?? 0}`
        : `あなたの星 ${state.result?.human?.stars ?? state.players[0]?.stars ?? 0}`;
    action = "終了";
  } else if (revealing) {
    stats =
      state.mode === "duel"
        ? `勝負 ${state.round}/${state.maxRounds}`
        : `ラウンド ${state.round}`;
    action = "公開中";
    bannerSeat = state.activePair?.a ?? humanSeat;
    bannerLabel = "勝負";
    const reveal = displayState.lastReveal;
    if (settled && reveal) {
      notice =
        reveal.winner === null
          ? "あいこ"
          : `${seatLabel(reveal.winner)}の勝ち · 星を獲得`;
    }
  } else if (selecting !== null) {
    stats =
      state.mode === "duel"
        ? `勝負 ${state.round}/${state.maxRounds} · 星 ${state.players[0]?.stars ?? 0}–${state.players[1]?.stars ?? 0}`
        : `ラウンド ${state.round} · 星 ${state.players.map((p) => p.stars).join("-")}`;
    if (humanTurn) {
      action = "カードを1枚選んで確定";
    } else {
      action = "CPUの選択待ち";
      notice = isHumanInActivePair(state, humanSeat) ? undefined : "この勝負は見学です";
    }
  }

  const result = state.result;
  const tableDetails =
    state.mode === "table" && result?.human ? (
      <div className="space-y-1 text-sm text-fg-muted">
        <p>
          {result.human.eliminated
            ? "脱落"
            : result.human.survived
              ? "生き残り"
              : "生存（星3つ未満）"}
          {" · "}
          順位：{result.human.rank}位 · 星{result.human.stars}
        </p>
        {result.standings ? (
          <ul className="text-xs text-fg-subtle">
            {result.standings.map((row) => (
              <li key={row.seat}>
                {row.rank}位 {seatLabel(row.seat)}：星{row.stars}
                {row.survived ? "（生き残り）" : row.eliminated ? "（脱落）" : ""}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    ) : null;

  return (
    <div
      className="le-scene mx-auto w-full max-w-lg space-y-2 sm:space-y-3"
      style={{
        "--le-turn-half": `${LE_TURN_HALF_MS}ms`,
        "--le-turn-delay": `${LE_FLIP_MS - LE_TURN_HALF_MS}ms`,
        "--le-flight-time": `${LE_STAR_MS}ms`,
      } as CSSProperties}
    >
      {isGameOver && result ? (
        <ResultPanel
          variant="inline"
          winners={result.winners}
          draw={result.draw}
          winnersLabel={
            result.draw
              ? undefined
              : result.winners.map((w) => seatLabel(w as PlayerId)).join("・")
          }
          details={tableDetails}
          onReplay={startGame}
          onLeave={resetToSetup}
          sfxSeat={isCpuMatch ? humanSeat : undefined}
        />
      ) : (
        <TurnBanner
          compact
          playerIndex={bannerSeat}
          playerLabel={bannerLabel}
          showTurnPhrase={!revealing}
          stats={stats}
          action={action}
          notice={notice}
        />
      )}

      <div data-board>
        <LimitedElementBoard
          state={displayState}
          board={board}
          seatLabel={seatLabel}
          previousBoard={settled ? getPublicBoard(state) : null}
          revealing={revealing}
          revealed={revealed}
          settled={settled}
          starTransfer={settled && !prefersReducedMotion()}
        />
      </div>

      {humanTurn && selecting !== null ? (
        <div className="space-y-1">
          <ElementHandFan
            hand={state.players[selecting].hand}
            legal={legal}
            picked={picked}
            onPick={(kind) => {
              setPicked(kind);
              playSfx("card-pick");
            }}
          />
          <div className="flex justify-center">
            <button
              type="button"
              disabled={picked === null}
              onClick={handleConfirm}
              className="btn-primary btn-md min-h-11 min-w-[8rem]"
            >
              確定
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

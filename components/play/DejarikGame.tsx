"use client";

import { localSeatLabel } from "@/lib/local-seat-label";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deriveDejarikFx } from "@/components/play/dejarik/DejarikFx";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { OnlineFirstPlayerPicker } from "@/components/play/shared/OnlineFirstPlayerPicker";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import {
  OnlineRoomGate,
  shouldShowOnlineRoomGate,
} from "@/components/play/shared/OnlineRoomGate";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import {
  PLAY_STACK_CLASS,
} from "@/components/play/shared/board-ui";
import { selectableClass } from "@/lib/chip-styles";
import { CpuDifficultyPicker } from "@/components/play/shared/CpuDifficultyPicker";
import {
  LocalCpuHumanSeatPicker,
  resolveHumanSeatPreference,
  type HumanSeatPreference,
} from "@/components/play/shared/LocalCpuHumanSeatPicker";
import {
  LocalFirstPlayerPicker,
  resolveFirstPlayerChoice,
  type FirstPlayerChoice,
} from "@/components/play/shared/LocalFirstPlayerPicker";
import { PlaySetupSection } from "@/components/play/shared/PlaySetupCard";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import type { DejarikOnlineState } from "@/lib/online/moves";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import {
  formatSeatLabel,
  formatWinnersWithNames,
  getSeatDisplayName,
} from "@/lib/online/player-labels";
import type { PlayMode } from "@/lib/online/types";
import { DejarikBoard } from "@/components/play/dejarik/DejarikBoard";
import {
  CREATURE_LABEL,
  placementHomeCells,
  type CreatureType,
} from "@/lib/play/dejarik/board";
import { dejarikCellAtPoint } from "@/lib/play/dejarik/board-visual";
import {
  chooseMove,
  type CpuDifficulty,
  type DejarikCpuMove,
} from "@/lib/play/dejarik/ai";
import {
  applyDejarikAttack,
  applyDejarikMove,
  applyPlacement,
  endScoutTurn,
  initialDejarik,
  legalAttackTargets,
  legalMoveTargets,
  placementPlayer,
  secondPlayer,
  stallLabelForPlayer,
  type DejarikState,
  type Player,
} from "@/lib/play/dejarik/state";
import { playSfx } from "@/hooks/useSfx";

type LocalPhase = "setup" | "active";
type MatchKind = "pvp" | "cpu";

const DESCRIPTION =
  "STAR WARSに登場するデジャリックを、ボドパッ！独自のルールで再現した2人用ゲーム。円形のホロ盤で4タイプのクリーチャーを動かし、相手のクリーチャーをすべて取れば勝ちです。";

function applyCpuMove(
  state: DejarikState,
  choice: DejarikCpuMove
): DejarikState | null {
  switch (choice.kind) {
    case "placement":
      return applyPlacement(state, choice.creatureType, choice.cell);
    case "move":
      return applyDejarikMove(state, choice.pieceId, choice.to);
    case "attack":
      return applyDejarikAttack(state, choice.pieceId, choice.to);
    case "endScoutTurn":
      return endScoutTurn(state);
    default:
      return null;
  }
}

function scoutContinuesTurn(state: DejarikState): boolean {
  const partial = state.scoutPartial;
  if (!partial) return false;
  return (
    (partial.didMove || partial.didAttack) &&
    !(partial.didMove && partial.didAttack)
  );
}

/** 攻撃の稲妻が届くまで（DejarikFx の BOLT_MS と合わせる） */
const SFX_BOLT_MS = 230;

/**
 * ホロチェスの効果音。演出と同じ差分（deriveDejarikFx）から、動き・攻撃・撃破を鳴らす。
 * 動きを減らす設定で演出が出なくても音は鳴らす。
 */
function useDejarikSfx(state: DejarikState | null) {
  const prevRef = useRef(state);
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = state;
    if (!prev || !state || prev === state) return;
    const ev = deriveDejarikFx(0, prev, state);
    if (!ev) return;
    if (ev.bolt) playSfx("zap");
    for (const g of ev.glides) {
      if (g.delay > 0) continue; // 攻撃側の前進は稲妻のあと（撃破音と重ねる）
      playSfx(g.teleport ? "zap" : "slide", { volume: g.teleport ? 0.6 : 1 });
    }
    if (ev.victims.length > 0) playSfx("shatter", { delayMs: ev.bolt ? SFX_BOLT_MS : 0 });
    if (ev.placed.length > 0) playSfx("select");
  }, [state]);
}

export function DejarikGame() {
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("dejarik");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [mode, setMode] = useState<PlayMode>("local");
  const [localPhase, setLocalPhase] = useState<LocalPhase>("setup");
  const [matchKind, setMatchKind] = useState<MatchKind>("pvp");
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>("normal");
  const [humanSeatPreference, setHumanSeatPreference] =
    useState<HumanSeatPreference>(0);
  const [humanSeat, setHumanSeat] = useState<Player>(0);
  const [localFirstChoice, setLocalFirstChoice] =
    useState<FirstPlayerChoice>(0);
  const [state, setState] = useState<DejarikState | null>(null);
  const [pieceSelection, setPieceSelection] = useState<{
    turnPlayer: number;
    pieceId: number;
  } | null>(null);
  const [placementType, setPlacementType] = useState<CreatureType | null>(null);
  const [placementHint, setPlacementHint] = useState<string | null>(null);
  const stateRef = useRef(state);

  const cpuSeat: Player = humanSeat === 0 ? 1 : 0;

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (
      online.room?.code &&
      (online.phase === "waiting" ||
        online.phase === "playing" ||
        online.phase === "finished")
    ) {
      setPlayMode({ mode: "online", roomCode: online.room.code });
    } else if (mode === "local" && localPhase === "active" && matchKind === "cpu") {
      setPlayMode({ mode: "cpu", humanSeat });
    } else if (mode === "local") {
      setPlayMode({ mode: "local" });
    }
  }, [
    online.room?.code,
    online.phase,
    mode,
    localPhase,
    matchKind,
    humanSeat,
    setPlayMode,
  ]);

  const startMatch = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      setMatchKind(kind);
      const seat = resolveHumanSeatPreference(humanSeatPreference);
      setHumanSeat(seat);
      setPlayMode(
        kind === "cpu" ? { mode: "cpu", humanSeat: seat } : { mode: "local" }
      );
      const first =
        kind === "pvp"
          ? (resolveFirstPlayerChoice(localFirstChoice, 2) as Player)
          : Math.random() < 0.5
            ? 0
            : 1;
      setState(initialDejarik(first));
      setPieceSelection(null);
      setPlacementType(null);
      setPlacementHint(null);
      setLocalPhase("active");
    },
    [recordLocalPlay, setPlayMode, humanSeatPreference, localFirstChoice]
  );

  const isOnline =
    online.phase === "playing" || online.phase === "finished";
  const onlineState = online.gameState as DejarikOnlineState | null;
  const activeState = isOnline && onlineState ? onlineState : state;
  useDejarikSfx(activeState);

  const placement = activeState?.phase === "placement";
  const playing = activeState?.phase === "playing";
  const gameOver = activeState?.phase === "game-over";

  const turnPlayer = activeState
    ? placement
      ? placementPlayer(activeState.placementStep, activeState.firstPlayer)
      : activeState.current
    : 0;

  const selectedPieceId =
    pieceSelection !== null && pieceSelection.turnPlayer === turnPlayer
      ? pieceSelection.pieceId
      : null;

  const scoutContinues = activeState ? scoutContinuesTurn(activeState) : false;

  const actingPieceId = useMemo(() => {
    if (!activeState) return null;
    if (scoutContinues && activeState.scoutPartial) {
      return selectedPieceId ?? activeState.scoutPartial.pieceId;
    }
    return selectedPieceId;
  }, [activeState, scoutContinues, selectedPieceId]);

  const humanTurn =
    isOnline || matchKind !== "cpu" || turnPlayer === humanSeat;

  const cpuThinking =
    !isOnline &&
    matchKind === "cpu" &&
    localPhase === "active" &&
    !gameOver &&
    turnPlayer === cpuSeat;

  const canInteract = !gameOver && (isOnline ? online.isMyTurn : humanTurn);

  useEffect(() => {
    if (isOnline || !cpuThinking) return;

    const delayMs =
      cpuDifficulty === "hard"
        ? 550 + Math.random() * 250
        : cpuDifficulty === "normal"
          ? 400 + Math.random() * 250
          : 300 + Math.random() * 200;

    const timer = window.setTimeout(() => {
      const snapshot = stateRef.current;
      if (!snapshot || snapshot.phase === "game-over") return;
      const actor =
        snapshot.phase === "placement"
          ? placementPlayer(snapshot.placementStep, snapshot.firstPlayer)
          : snapshot.current;
      if (actor !== cpuSeat) return;

      const choice = chooseMove(snapshot, cpuDifficulty, cpuSeat);
      if (!choice) return;
      const next = applyCpuMove(snapshot, choice);
      if (!next) return;
      setState(next);
      setPieceSelection(null);
      setPlacementType(null);
      setPlacementHint(null);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [cpuThinking, cpuSeat, cpuDifficulty, state, isOnline]);

  const placementSecond = activeState
    ? secondPlayer(activeState.firstPlayer)
    : 1;

  const scoutEndVisible = useMemo(() => {
    if (!activeState?.scoutPartial || !playing || !canInteract) return false;
    return scoutContinuesTurn(activeState);
  }, [activeState, playing, canInteract]);

  const onCell = useCallback(
    (cell: number) => {
      if (!activeState || !canInteract) return;

      if (placement) {
        const player = placementPlayer(
          activeState.placementStep,
          activeState.firstPlayer
        );
        const homes = placementHomeCells(player);
        if (!placementType) {
          setPlacementHint("先に盤の下で置きたいクリーチャーを選んでください。");
          return;
        }
        if (!homes.includes(cell) || activeState.cells[cell] !== null) {
          setPlacementHint(
            "自分のホーム半円（光った外輪）の空きマスをタップしてください。"
          );
          return;
        }
        if (isOnline) {
          void online.handleMove({
            type: "dejarik-place",
            creature: placementType,
            cell,
          });
          setPlacementType(null);
          setPlacementHint(null);
          return;
        }
        const next = applyPlacement(activeState, placementType, cell);
        if (next) {
          setState(next);
          setPlacementType(null);
          setPlacementHint(null);
        }
        return;
      }

      if (!playing) return;

      const occupantId = activeState.cells[cell];

      if (actingPieceId !== null) {
        const attacks = legalAttackTargets(activeState, actingPieceId);
        const moves = legalMoveTargets(activeState, actingPieceId);
        if (attacks.includes(cell)) {
          if (isOnline) {
            void online.handleMove({
              type: "dejarik-attack",
              pieceId: actingPieceId,
              to: cell,
            });
            return;
          }
          const next = applyDejarikAttack(activeState, actingPieceId, cell);
          if (next) {
            setState(next);
            setPieceSelection(
              next.scoutPartial?.pieceId === actingPieceId
                ? { turnPlayer, pieceId: actingPieceId }
                : null
            );
          }
          return;
        }
        if (moves.includes(cell)) {
          if (isOnline) {
            void online.handleMove({
              type: "dejarik-move",
              pieceId: actingPieceId,
              to: cell,
            });
            return;
          }
          const next = applyDejarikMove(activeState, actingPieceId, cell);
          if (next) {
            setState(next);
            setPieceSelection(
              next.scoutPartial?.pieceId === actingPieceId
                ? { turnPlayer, pieceId: actingPieceId }
                : null
            );
          }
          return;
        }
      }

      if (occupantId === null) {
        setPieceSelection(null);
        return;
      }
      const piece = activeState.pieces[occupantId];
      if (!piece || piece.owner !== activeState.current) {
        setPieceSelection(null);
        return;
      }
      if (activeState.scoutPartial && activeState.scoutPartial.pieceId !== occupantId) {
        return;
      }
      setPieceSelection({ turnPlayer, pieceId: occupantId });
    },
    [
      activeState,
      canInteract,
      placement,
      playing,
      placementType,
      actingPieceId,
      turnPlayer,
      isOnline,
      online,
    ]
  );

  const onBoardPointer = useCallback(
    (event: React.PointerEvent<SVGSVGElement>) => {
      if (!canInteract) return;
      const svg = event.currentTarget;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const { x, y } = point.matrixTransform(ctm.inverse());
      const cell = dejarikCellAtPoint(x, y);
      if (cell !== null) onCell(cell);
    },
    [onCell, canInteract]
  );

  const { reset: resetOnline } = online;
  const reset = useCallback(() => {
    resetOnline();
    setLocalPhase("setup");
    setState(null);
    setPieceSelection(null);
    setPlacementType(null);
    setPlacementHint(null);
    setMode("local");
    setMatchKind("pvp");
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);

  const isSetupScreen =
    (localPhase === "setup" && online.phase === "idle") || online.phase === "waiting";
  usePlaySetupNavigation(isSetupScreen, reset);

  const highlightCells = new Set<number>();
  if (activeState) {
    if (placement && canInteract) {
      for (const c of placementHomeCells(turnPlayer)) {
        if (activeState.cells[c] === null) highlightCells.add(c);
      }
    } else if (playing && actingPieceId !== null && canInteract) {
      for (let c = 0; c < activeState.cells.length; c++) {
        if (activeState.cells[c] === actingPieceId) highlightCells.add(c);
      }
      for (const d of legalMoveTargets(activeState, actingPieceId)) {
        highlightCells.add(d);
      }
      for (const d of legalAttackTargets(activeState, actingPieceId)) {
        highlightCells.add(d);
      }
    }
  }

  const roomPlayers = isOnline ? online.players : [];

  const replayProps = getOnlineResultReplayProps(
    isOnline,
    online,
    () => online.handleRematch({ firstPlayer }),
    reset
  );

  const winDetails =
    gameOver && activeState?.winner !== null
      ? isOnline
        ? activeState!.winReason === "stall"
          ? `${getSeatDisplayName(roomPlayers, activeState!.winner!)} の勝ち（残り1体の相手が3手以内にこちらのクリーチャーを取れませんでした）。`
          : `${getSeatDisplayName(roomPlayers, activeState!.winner!)} が相手のクリーチャーをすべて除去しました。`
        : activeState!.winReason === "stall"
          ? matchKind === "cpu" && activeState!.winner === humanSeat
            ? "あなたの勝ち（残り1体の相手が3手以内にこちらのクリーチャーを取れませんでした）。"
            : matchKind === "cpu" && activeState!.winner === cpuSeat
              ? "CPUの勝ち（残り1体の相手が3手以内にこちらのクリーチャーを取れませんでした）。"
              : `${localSeatLabel(activeState!.winner!)}の勝ち（残り1体の相手が3手以内にこちらのクリーチャーを取れませんでした）。`
          : matchKind === "cpu" && activeState!.winner === humanSeat
            ? "あなたが相手のクリーチャーをすべて除去しました。"
            : matchKind === "cpu" && activeState!.winner === cpuSeat
              ? "CPUがあなたのクリーチャーをすべて除去しました。"
              : `${localSeatLabel(activeState!.winner!)}が相手のクリーチャーをすべて除去しました。`
      : null;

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

  if (localPhase === "setup" && online.phase === "idle") {
    return (
      <OnlineSetupPanel
        title="ホロチェス"
        description={DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={(displayName) => online.handleCreate(displayName)}
        onJoinRoom={online.handleJoin}
        onStartLocal={startMatch}
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
        extra={(kind) =>
          kind === "pvp" ? (
            <LocalFirstPlayerPicker
              value={localFirstChoice}
              onChange={setLocalFirstChoice}
            />
          ) : (
            <>
              <PlaySetupSection label="CPUの強さ">
                <CpuDifficultyPicker
                  value={cpuDifficulty}
                  onChange={setCpuDifficulty}
                />
              </PlaySetupSection>
              <LocalCpuHumanSeatPicker
                humanSeat={humanSeatPreference}
                onHumanSeatChange={setHumanSeatPreference}
              />
            </>
          )
        }
      />
    );
  }

  if (!activeState) return null;

  const localPlayerLabel =
    matchKind === "cpu" && turnPlayer === cpuSeat
      ? "CPU"
      : matchKind === "cpu" && turnPlayer === humanSeat
        ? "あなた"
        : localSeatLabel(turnPlayer);

  const defaultPlayingAction =
    scoutEndVisible && selectedPieceId === null
      ? "スカウトをタップするか、光ったマスで続けて操作してください。"
      : actingPieceId === null
        ? "自分のクリーチャーをタップしてください。"
        : "光った空きマスを押すと移動し、光った敵を押すと攻撃します。";

  const turnAction = isOnline
    ? !online.isMyTurn
      ? "相手の手番です"
      : placement
        ? "盤の下で種類を選び、光ったホーム半円の空きマスをタップしてください。"
        : defaultPlayingAction
    : cpuThinking
      ? "CPUの手番…"
      : undefined;

  return (
    <div className={PLAY_STACK_CLASS}>
      {gameOver && activeState.winner !== null && (
        <ResultPanel
          sfxSeat={isOnline ? online.mySeat : undefined}
          variant="inline"
          winners={[activeState.winner]}
          winnersLabel={
            isOnline
              ? formatWinnersWithNames(roomPlayers, [activeState.winner])
              : undefined
          }
          details={
            winDetails ? <p className="text-fg-muted">{winDetails}</p> : undefined
          }
          onReplay={isOnline ? undefined : () => startMatch(matchKind)}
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
        />
      )}

      {!gameOver && (
        <TurnBanner
          myTurn={isOnline ? online.isMyTurn : undefined}
          playerIndex={turnPlayer}
          playerLabel={
            isOnline
              ? formatSeatLabel(roomPlayers, turnPlayer)
              : localPlayerLabel
          }
          stats={
            placement
              ? `配置 ${activeState.placementStep + 1}/8 · 先手は${
                  isOnline
                    ? formatSeatLabel(roomPlayers, activeState.firstPlayer)
                    : localSeatLabel(activeState.firstPlayer)
                }`
              : [
                  isOnline
                    ? `先手：${formatSeatLabel(roomPlayers, activeState.firstPlayer)}`
                    : `先手：${localSeatLabel(activeState.firstPlayer)}`,
                  stallLabelForPlayer(activeState, turnPlayer),
                ]
                  .filter(Boolean)
                  .join(" · ")
          }
          action={
            turnAction ??
            (placement
              ? "盤の下で種類を選び、光ったホーム半円の空きマスをタップしてください。"
              : defaultPlayingAction)
          }
          notice={
            placement
              ? placementHint ??
                (activeState.placementStep === 0
                  ? isOnline
                    ? `配置は後手の${formatSeatLabel(roomPlayers, placementSecond)} からです。`
                    : `配置は後手の${localSeatLabel(placementSecond)}からです。`
                  : undefined)
              : scoutEndVisible
                ? "スカウトで続けるか、盤の下の「手番終了」を押してください。"
                : undefined
          }
        />
      )}

      <div
        data-board
        className={[
          "relative mx-auto max-w-md rounded-full bg-gradient-to-b from-amber-950/40 to-black/60 p-3 ring-1 ring-cyan-300/20 shadow-[0_0_40px_-8px_rgba(103,232,249,0.35),0_18px_40px_-14px_rgba(0,0,0,0.75)]",
          !canInteract ? "pointer-events-none opacity-95" : "",
        ].join(" ")}
      >
        <DejarikBoard
          state={activeState}
          highlightCells={highlightCells}
          highlightPlayer={turnPlayer}
          selectedPieceId={canInteract ? actingPieceId : null}
          onPointerDown={onBoardPointer}
          fx
        />
        <p className="mt-2 text-center text-xs text-fg-subtle">
          クリーチャーは常に盤の中心を向きます。
        </p>
      </div>

      {!gameOver && placement && canInteract && (
        <div className="flex flex-wrap justify-center gap-2">
          <p className="w-full text-center text-xs text-fg-muted">
            残り{activeState.unplaced[turnPlayer].length}体。置く型を選んでください。
          </p>
          {activeState.unplaced[turnPlayer].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setPlacementType(type);
                setPlacementHint(null);
              }}
              aria-pressed={placementType === type}
              className={`min-h-10 rounded-full px-4 text-sm transition ${selectableClass(placementType === type)}`}
            >
              {CREATURE_LABEL[type]}
            </button>
          ))}
        </div>
      )}

      {!gameOver && scoutEndVisible && (
        <div className="flex justify-center">
          <button
            type="button"
            className="btn-secondary btn-md rounded-full"
            onClick={() => {
              if (isOnline) {
                void online.handleMove({ type: "dejarik-scout-end" });
                setPieceSelection(null);
                return;
              }
              const next = endScoutTurn(activeState);
              if (next) {
                setState(next);
                setPieceSelection(null);
              }
            }}
          >
            手番終了
          </button>
        </div>
      )}
    </div>
  );
}

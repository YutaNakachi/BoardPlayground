"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "@/components/play/three-fields/fields.module.css";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { HandoffGate } from "@/components/play/shared/HandoffGate";
import { CpuDifficultyPicker } from "@/components/play/shared/CpuDifficultyPicker";
import { OnlineRoomGate, shouldShowOnlineRoomGate } from "@/components/play/shared/OnlineRoomGate";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import { PlaySetupSection } from "@/components/play/shared/PlaySetupCard";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { BOARD_ACTIONS_CLASS, CELL_FOCUS_CLASS, PLAY_STACK_CLASS, boardFrameClass } from "@/components/play/shared/board-ui";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import type { ThreeFieldsOnlineState } from "@/lib/online/move-adapters/three-fields";
import { getSeatDisplayName } from "@/lib/online/player-labels";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { cpuThinkDelayMs } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { chooseThreeFieldsPlacement } from "@/lib/play/three-fields/ai";
import {
  BATTLES_PER_MATCH,
  CARD_VALUES,
  FIELD_COUNT,
  FIELD_NAMES,
  ROUNDS_PER_BATTLE,
  battleWins,
  createThreeFields,
  fieldTotals,
  lastResult,
  matchWinner,
  nextBattle,
  other,
  publicView,
  submitPlacement,
  type BattleResult,
  type FieldOwner,
  type FieldsPlayer,
  type Placement,
  type ThreeFieldsState,
} from "@/lib/play/three-fields";
import { localSeatLabel } from "@/lib/local-seat-label";
import { getPlayerTurnStyle, playerPieceClasses } from "@/lib/player-colors";
import type { PlayMode } from "@/lib/online/types";

type LocalPhase = "setup" | "playing";
type Draft = [number | null, number | null, number | null];

const EMPTY_DRAFT: Draft = [null, null, null];

const SETUP_DESCRIPTION =
  "2人とも1〜9の札を1枚ずつ持ちます。1戦は3回に分けて、毎回3枚を左・中・右の場に1枚ずつ伏せて置き、2人そろったら同時に表にします。3回置き終えたら場ごとに合計を比べ、2つの場を取った方がその戦の勝ち。3戦して勝ち数の多い方の勝ちです。";

/** 場に置いた札（表・裏・空き） */
function SlotCard({
  value,
  seat,
  hidden = false,
  peek = false,
  draft = false,
  flip = false,
  flipDelayMs = 0,
}: {
  value: number | null;
  seat: FieldsPlayer;
  hidden?: boolean;
  /** 伏せたまま、自分にだけ数字を見せる（下書き・確定済み） */
  peek?: boolean;
  draft?: boolean;
  flip?: boolean;
  flipDelayMs?: number;
}) {
  const box = "flex h-6 w-full max-w-14 items-center justify-center rounded-md";
  if (hidden) {
    return <span className={`${box} border shadow-sm ${getPlayerTurnStyle(seat).border} ${styles.back}`} aria-label="伏せた札" />;
  }
  if (value === null) {
    return <span className={`${box} border border-dashed border-surface-border/80`} aria-hidden />;
  }
  const face = peek
    ? `${styles.peek} text-fg ${getPlayerTurnStyle(seat).border}`
    : `bg-fg text-surface-base ${getPlayerTurnStyle(seat).surfaceBorder}`;
  return (
    <span
      className={`${box} border font-display text-sm font-black tabular-nums shadow-sm ${face} ${
        draft ? `ring-2 ring-offset-1 ring-offset-surface-base ${getPlayerTurnStyle(seat).pieceRing} ${styles.drop}` : ""
      } ${flip ? styles.flip : ""}`}
      style={flip ? ({ "--flip-delay": `${flipDelayMs}ms` } as CSSProperties) : undefined}
    >
      {value}
    </span>
  );
}

/** 公開でめくれる札を場ごとにずらす間隔（3つの場で合計 0.6 秒以内） */
const FLIP_STAGGER_MS = 90;

function diffText(d: number): string {
  return d > 0 ? `+${d}` : d < 0 ? `${d}` : "±0";
}

type SideProps = {
  seat: FieldsPlayer;
  field: number;
  state: ThreeFieldsState;
  /** 盤の下側か（下側は中央から下へ、上側は中央から上へ並べる） */
  bottom: boolean;
  /** この席の伏せ札を表で見せるか（置いている本人・終局後） */
  showPending: boolean;
  draft: Draft | null;
  flipRound: number | null;
};

function FieldSide({ seat, field, state, bottom, showPending, draft, flipRound }: SideProps) {
  const rows = state.revealed[seat];
  const pending = state.pending[seat];
  const slots = Array.from({ length: ROUNDS_PER_BATTLE }, (_, r) => {
    if (r < rows.length) {
      return (
        <SlotCard key={r} seat={seat} value={rows[r]![field]!} flip={flipRound === r} flipDelayMs={field * FLIP_STAGGER_MS} />
      );
    }
    if (r === rows.length && state.step === "place") {
      if (draft) return <SlotCard key={r} seat={seat} value={draft[field]} peek draft={draft[field] !== null} />;
      if (pending) return <SlotCard key={r} seat={seat} value={pending[field]} peek hidden={!showPending} />;
    }
    return <SlotCard key={r} seat={seat} value={null} />;
  });
  const total = fieldTotals(rows)[field]!;
  return (
    <div className="flex items-center gap-1">
      <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5">{bottom ? slots : [...slots].reverse()}</div>
      <span
        className={`flex w-6 shrink-0 flex-col items-center text-[10px] font-bold leading-3 tabular-nums ${getPlayerTurnStyle(seat).label}`}
        aria-label={`合計${total}`}
      >
        計<span className="font-display text-sm leading-5">{total}</span>
      </span>
    </div>
  );
}

function OwnerBadge({ owner, name, animate }: { owner: FieldOwner; name: (s: FieldsPlayer) => string; animate: boolean }) {
  const pop = animate ? styles.won : "";
  if (owner === null) {
    return (
      <span className={`rounded-full border border-surface-border bg-surface-overlay px-2 text-[11px] font-bold text-fg-muted ${pop}`}>
        同点
      </span>
    );
  }
  const style = getPlayerTurnStyle(owner);
  return (
    <span className={`rounded-full border px-2 text-[11px] font-bold ${style.border} ${style.bg} ${style.label} ${pop}`}>
      {name(owner)}
    </span>
  );
}

/** 公開中・決着時に、盤の上下どちらが誰の札かを示す */
function SideLabel({ seat, name, position }: { seat: FieldsPlayer; name: string; position: "上" | "下" }) {
  return (
    <p className={`flex items-center gap-1 px-1.5 text-[11px] font-bold leading-5 ${getPlayerTurnStyle(seat).label}`}>
      <span className={`h-2 w-2 rounded-full ${playerPieceClasses(seat)}`} aria-hidden />
      {position}：{name}の札
    </p>
  );
}

function RemainingCards({ seat, name, cards }: { seat: FieldsPlayer; name: string; cards: readonly number[] }) {
  return (
    <div className="flex min-h-5 flex-wrap items-center gap-1 px-1 text-[11px] text-fg-muted" aria-label={`${name}の残りの札`}>
      <span className={getPlayerTurnStyle(seat).label}>{name}の残り</span>
      {cards.length === 0 ? <span>なし</span> : null}
      {cards.map((c) => (
        <span
          key={c}
          className="inline-flex h-5 w-4 items-center justify-center rounded border border-surface-border bg-surface-overlay font-bold tabular-nums text-fg"
        >
          {c}
        </span>
      ))}
    </div>
  );
}

function battleText(r: BattleResult, name: (s: FieldsPlayer) => string): string {
  const count = (p: FieldsPlayer) => r.fieldOwners.filter((o) => o === p).length;
  if (r.winner === null) {
    const ties = r.fieldOwners.filter((o) => o === null).length;
    return ties === 3 ? "全部同点で引き分け" : `${count(0)}場ずつで引き分け`;
  }
  return `${name(r.winner)}が${count(r.winner)}場取って勝ち`;
}

/**
 * オンラインの公開状態を盤の表示用に組み直す。相手の伏せ札は中身を持たない裏向きの印だけ。
 * showEnd のときは自動で次の戦へ進む前の、直前の戦の決着を見せる。
 */
function onlineBoardState(s: ThreeFieldsOnlineState, seat: FieldsPlayer, showEnd: boolean): ThreeFieldsState {
  if (showEnd && s.lastBattle) {
    return {
      battle: s.lastBattle.battle,
      round: ROUNDS_PER_BATTLE,
      step: "battle-end",
      hands: [[], []],
      revealed: s.lastBattle.revealed,
      pending: [null, null],
      results: s.results.slice(0, s.lastBattle.battle + 1),
    };
  }
  const pending: [Placement | null, Placement | null] = [null, null];
  pending[seat] = s.myPending ?? null;
  if (s.committedReady[other(seat)]) pending[other(seat)] = [0, 0, 0];
  return {
    battle: s.battle,
    round: s.round,
    step: s.phase === "game-over" ? "over" : "place",
    hands: s.hands,
    revealed: s.revealed,
    pending,
    results: s.results,
  };
}

export function ThreeFieldsGame() {
  const { recordLocalPlay, playMode, setPlayMode } = usePlayPage();
  const { onlineEnabled } = usePlayStats();
  const online = useOnlineRoom("three-fields");
  const [mode, setMode] = useState<PlayMode>("local");
  const [phase, setPhase] = useState<LocalPhase>("setup");
  const [difficulty, setDifficulty] = useState<CpuDifficulty>("normal");
  const [localState, setLocalState] = useState<ThreeFieldsState | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [selected, setSelected] = useState<number | null>(null);
  /** 同じ画面の2人対戦で、端末を渡したあとに開始を押した「戦-回-席」 */
  const [handoff, setHandoff] = useState<string | null>(null);
  /** 同じ画面の2人対戦で、表にした結果を見て次へ進んだ「戦-回」 */
  const [revealAck, setRevealAck] = useState<string | null>(null);
  /** オンラインで、決着を見て「次の戦へ」を押した「対局-戦」 */
  const [battleAck, setBattleAck] = useState<string | null>(null);

  const onlinePlaying = online.phase === "playing" || online.phase === "finished";
  const onlineState =
    onlinePlaying && online.gameState && "lastBattle" in online.gameState
      ? (online.gameState as ThreeFieldsOnlineState)
      : null;
  const mySeat: FieldsPlayer | null = online.mySeat === 0 || online.mySeat === 1 ? online.mySeat : null;
  const onlineRoundKey = onlineState ? `${online.room?.roundId}-${onlineState.battle}-${onlineState.round}` : null;
  // 公開されて次の回に進んだら、手元の置きかけを捨てる
  const [draftRoundKey, setDraftRoundKey] = useState(onlineRoundKey);
  if (draftRoundKey !== onlineRoundKey) {
    setDraftRoundKey(onlineRoundKey);
    setDraft(EMPTY_DRAFT);
    setSelected(null);
  }
  // めくる演出は、この画面で見ているあいだに新しく表になったときだけ。再読み込み直後の盤は動かさない
  const revealId = onlineState
    ? `${online.room?.roundId}-${onlineState.battle}-${onlineState.round}`
    : localState
      ? `local-${localState.battle}-${localState.round}`
      : null;
  const [seenRevealId, setSeenRevealId] = useState(revealId);
  const [animateReveal, setAnimateReveal] = useState(false);
  if (seenRevealId !== revealId) {
    setSeenRevealId(revealId);
    setAnimateReveal(seenRevealId !== null && revealId !== null);
  }

  const cpu = playMode.mode === "cpu";
  const humanSeat: FieldsPlayer = 0;
  const cpuSeat: FieldsPlayer = 1;

  const { reset: resetOnline } = online;
  const backToSetup = useCallback(() => {
    resetOnline();
    setPhase("setup");
    setLocalState(null);
    setMode("local");
    setPlayMode({ mode: "local" });
  }, [resetOnline, setPlayMode]);
  usePlaySetupNavigation((phase === "setup" && online.phase === "idle") || online.phase === "waiting", backToSetup);

  useEffect(() => {
    if (online.room?.code && online.phase !== "idle") setPlayMode({ mode: "online", roomCode: online.room.code });
  }, [online.room?.code, online.phase, setPlayMode]);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      setPlayMode(kind === "cpu" ? { mode: "cpu", humanSeat: 0 } : { mode: "local" });
      setLocalState(createThreeFields());
      setDraft(EMPTY_DRAFT);
      setSelected(null);
      setHandoff(null);
      setRevealAck(null);
      setPhase("playing");
    },
    [recordLocalPlay, setPlayMode]
  );

  // CPU は人間とは独立に、戦・回ごとに1回だけ置き方を決める。渡すのは公開情報だけ
  const stateRef = useRef(localState);
  useEffect(() => {
    stateRef.current = localState;
  }, [localState]);
  const cpuKey =
    cpu && phase === "playing" && localState?.step === "place" && localState.pending[cpuSeat] === null
      ? `${localState.battle}-${localState.round}-${difficulty}`
      : null;
  useEffect(() => {
    if (cpuKey === null) return;
    const keyOf = (s: ThreeFieldsState) => `${s.battle}-${s.round}-${difficulty}`;
    const timer = window.setTimeout(() => {
      const cur = stateRef.current;
      if (!cur || keyOf(cur) !== cpuKey) return;
      const placement = chooseThreeFieldsPlacement(publicView(cur, cpuSeat), difficulty);
      setLocalState((latest) => {
        if (!latest || keyOf(latest) !== cpuKey || latest.step !== "place" || latest.pending[cpuSeat] !== null) return latest;
        return submitPlacement(latest, cpuSeat, placement) ?? latest;
      });
    }, cpuThinkDelayMs(difficulty));
    return () => window.clearTimeout(timer);
  }, [cpuKey, difficulty, cpuSeat]);

  const { handleMove } = online;
  const confirm = useCallback(
    (seat: FieldsPlayer) => {
      if (draft.some((c) => c === null)) return;
      if (onlineState) {
        // 3回目の置き直しも含め、確定した並びだけを送る
        void handleMove({ type: "three-fields-place", placement: draft as Placement })?.catch(() => undefined);
        return;
      }
      if (!localState) return;
      const next = submitPlacement(localState, seat, draft as number[]);
      if (!next) return;
      setLocalState(next);
      setDraft(EMPTY_DRAFT);
      setSelected(null);
    },
    [localState, onlineState, handleMove, draft]
  );

  const goNextBattle = useCallback(() => {
    if (onlineState?.lastBattle) {
      setBattleAck(`${online.room?.roundId}-${onlineState.lastBattle.battle}`);
      return;
    }
    if (!localState) return;
    const next = nextBattle(localState);
    if (next) setLocalState(next);
  }, [localState, onlineState, online.room?.roundId]);

  if (shouldShowOnlineRoomGate(online)) {
    return <OnlineRoomGate online={online} onStart={() => online.handleStart()} />;
  }

  if (phase === "setup" && !onlinePlaying) {
    return (
      <OnlineSetupPanel
        title="三つ場取り"
        description={SETUP_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={onlineEnabled}
        onCreateRoom={online.handleCreate}
        onJoinRoom={online.handleJoin}
        onStartLocal={startLocal}
        loading={online.loading}
        initialJoinCode={online.joinCodeFromUrl}
        error={online.error}
        extra={(kind) =>
          kind === "cpu" ? (
            <PlaySetupSection label="CPUの強さ" hint="あなたはピンク、CPUはブルーです。">
              <CpuDifficultyPicker value={difficulty} onChange={setDifficulty} />
            </PlaySetupSection>
          ) : null
        }
      />
    );
  }

  if (onlinePlaying && (!onlineState || mySeat === null)) return null;
  // 戦の決着は、本人が次の戦で置き始めるまで見せる（サーバーは待たずに次の戦へ進む）
  const showBattleEnd =
    !!onlineState?.lastBattle &&
    onlineState.phase !== "game-over" &&
    onlineState.round === 0 &&
    !onlineState.myPending &&
    onlineState.lastBattle.battle === onlineState.battle - 1 &&
    battleAck !== `${online.room?.roundId}-${onlineState.lastBattle.battle}`;
  const state = onlineState && mySeat !== null ? onlineBoardState(onlineState, mySeat, showBattleEnd) : localState;
  if (!state) return null;

  const isOnline = onlineState !== null && mySeat !== null;
  const seatName = (seat: FieldsPlayer) =>
    isOnline ? getSeatDisplayName(online.players, seat) : cpu ? (seat === humanSeat ? "あなた" : "CPU") : localSeatLabel(seat);
  const over = state.step === "over";
  const revealKey = `${state.battle}-${state.round}`;
  /** 同じ画面の2人対戦で、表にした直後の確認中 */
  const revealPause =
    !cpu && !isOnline && state.step === "place" && state.round > 0 && state.pending[0] === null && state.pending[1] === null && revealAck !== revealKey;
  // 置く人：同じ画面ならピンク→ブルーの順。CPU 対戦では人間だけ。オンラインは自分だけ
  const actor: FieldsPlayer | null =
    state.step !== "place" || revealPause
      ? null
      : isOnline
        ? state.pending[mySeat] === null
          ? mySeat
          : null
        : cpu
          ? state.pending[humanSeat] === null
            ? humanSeat
            : null
          : state.pending[0] === null
            ? 0
            : state.pending[1] === null
              ? 1
              : null;
  // 置く人がいないとき：オンラインは自分、CPU 対戦は人間、同じ画面では直前に確定して端末を持っているブルーを下側に保つ
  const bottomSeat: FieldsPlayer = isOnline ? mySeat : actor ?? (cpu ? humanSeat : 1);
  const topSeat = other(bottomSeat);

  if (!cpu && !isOnline && actor !== null && handoff !== `${revealKey}-${actor}`) {
    return (
      <HandoffGate
        eyebrow={`第${state.battle + 1}戦 · ${state.round + 1}回目`}
        title={`${seatName(actor)}の番です`}
        description="端末を受け取ったら開始してください。相手に見られないように、残りの札から3枚を左・中・右の場に1枚ずつ伏せて置きます。"
        continueLabel="札を見る"
        onContinue={() => {
          setHandoff(`${revealKey}-${actor}`);
          setDraft(EMPTY_DRAFT);
          setSelected(null);
        }}
      />
    );
  }

  const result = state.step === "place" ? null : lastResult(state);
  const wins = battleWins(state.results);
  const winner = over ? matchWinner(state.results) : null;
  const flipRound = animateReveal && state.round > 0 ? state.round - 1 : null;
  const totalsBottom = fieldTotals(state.revealed[bottomSeat]);
  const totalsTop = fieldTotals(state.revealed[topSeat]);
  // 確定の送信中は置き方を変えさせない。失敗したら同じ下書きから続けられる
  const sending = isOnline && online.movePending;
  const placeOnField = (field: number) => {
    if (actor === null || sending) return;
    const next: Draft = [...draft];
    if (selected !== null) {
      const from = next.indexOf(selected);
      if (from >= 0) next[from] = null;
      next[field] = selected;
      setSelected(null);
    } else if (next[field] !== null) {
      next[field] = null;
    } else {
      return;
    }
    setDraft(next);
  };

  const pickCard = (card: number) => {
    if (actor === null || sending) return;
    setSelected((cur) => (cur === card ? null : card));
  };

  const placedCount = draft.filter((c) => c !== null).length;
  const waitingCpu = cpu && state.step === "place" && state.pending[humanSeat] !== null && state.pending[cpuSeat] === null;
  const waitingOpponent = isOnline && state.step === "place" && actor === null;
  const opponentPlaced = isOnline && state.pending[topSeat] !== null;

  const action = (() => {
    if (state.step === "battle-end" && result) return battleText(result, seatName);
    if (over) return undefined;
    if (revealPause) return `${state.round}回目を表にした`;
    if (waitingCpu) return "CPUが置き方を考えています…";
    if (waitingOpponent) return "相手の確定待ち";
    if (actor === null) return undefined;
    if (selected !== null) return `${selected}の札を置く場を選ぶ`;
    if (placedCount === FIELD_COUNT) return "置き直すか、確定する";
    return "札を選び、場を選んで伏せる";
  })();

  const bannerSeat: FieldsPlayer = actor ?? (result?.winner ?? (waitingCpu ? cpuSeat : waitingOpponent ? topSeat : 0));
  const bannerLabel =
    actor !== null
      ? seatName(actor)
      : state.step === "battle-end"
        ? "結果"
        : waitingCpu
          ? "CPU"
          : waitingOpponent
            ? seatName(topSeat)
            : "公開";
  const notice = isOnline
    ? online.moveError ?? (actor !== null && opponentPlaced ? "相手は置き終えた" : undefined)
    : undefined;

  const hand = actor !== null ? state.hands[actor] : state.hands[bottomSeat];

  return (
    <div className={PLAY_STACK_CLASS}>
      {over ? (
        <ResultPanel
          variant="inline"
          winners={winner === null ? [0, 1] : [winner]}
          winnersLabel={winner === null ? undefined : seatName(winner)}
          draw={winner === null}
          sfxSeat={isOnline ? mySeat : undefined}
          {...getOnlineResultReplayProps(isOnline, online, () => online.handleRematch(), backToSetup)}
          details={
            <ul className="space-y-0.5 text-sm text-fg-muted">
              {state.results.map((r, i) => (
                <li key={i}>
                  第{i + 1}戦：{battleText(r, seatName)}
                </li>
              ))}
              <li className="font-bold text-fg">
                {seatName(0)} {wins[0]}勝 · {seatName(1)} {wins[1]}勝
              </li>
            </ul>
          }
        />
      ) : null}

      {!over ? (
        <TurnBanner
          compact
          myTurn={cpu || isOnline ? actor !== null && !online.movePending : undefined}
          playerIndex={bannerSeat}
          playerLabel={bannerLabel}
          showTurnPhrase={actor !== null || waitingCpu}
          stats={state.step === "place" ? `${state.round + 1}回目／${ROUNDS_PER_BATTLE}回` : `第${state.battle + 1}戦`}
          action={action}
          notice={notice}
        />
      ) : null}

      <div className="space-y-2">
        <div className="flex min-h-6 items-center justify-between gap-2 px-1 text-xs">
          <span className="font-bold text-fg">
            第{Math.min(state.battle + 1, BATTLES_PER_MATCH)}戦<span className="font-normal text-fg-muted">／{BATTLES_PER_MATCH}戦</span>
          </span>
          <span className="flex items-center gap-2">
            {([0, 1] as const).map((s) => (
              <span key={s} className="flex items-center gap-1">
                <span className={`h-2.5 w-2.5 rounded-full ${playerPieceClasses(s)}`} aria-hidden />
                <span className={getPlayerTurnStyle(s).label}>{seatName(s)}</span>
                <span className="font-bold tabular-nums text-fg">{wins[s]}勝</span>
              </span>
            ))}
          </span>
        </div>

        <div data-board className={boardFrameClass("slate", "w-full max-w-xl p-1")}>
          {actor === null ? <SideLabel seat={topSeat} name={seatName(topSeat)} position="上" /> : null}
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: FIELD_COUNT }, (_, f) => {
              const d = totalsBottom[f]! - totalsTop[f]!;
              const lead: FieldsPlayer | null = d > 0 ? bottomSeat : d < 0 ? topSeat : null;
              const fieldDraftCard = actor !== null ? draft[f] : null;
              const canTap = actor !== null && !sending && (selected !== null || fieldDraftCard !== null);
              const bottomSide = (
                <FieldSide
                  seat={bottomSeat}
                  field={f}
                  state={state}
                  bottom
                  showPending={cpu || isOnline || over}
                  draft={actor !== null ? draft : null}
                  flipRound={flipRound}
                />
              );
              const fieldOwner = result?.fieldOwners[f] ?? null;
              const wonGlow =
                fieldOwner === null
                  ? ""
                  : `ring-2 ${getPlayerTurnStyle(fieldOwner).sectionRing} ${getPlayerTurnStyle(fieldOwner).glow} ${
                      animateReveal ? styles.fieldWon : ""
                    }`;
              return (
                <div
                  key={f}
                  className={`flex flex-col items-stretch gap-1 rounded-xl border border-surface-border p-1 ${styles.felt} ${wonGlow}`}
                >
                  <div className="px-1">
                    <FieldSide seat={topSeat} field={f} state={state} bottom={false} showPending={over} draft={null} flipRound={flipRound} />
                  </div>
                  <div className="flex min-h-6 items-center justify-center gap-1 border-y border-surface-border/70 py-0.5">
                    <span className="text-[11px] font-bold text-fg-muted">{FIELD_NAMES[f]}</span>
                    {result ? <OwnerBadge owner={fieldOwner} name={seatName} animate={animateReveal} /> : null}
                    <span
                      className={`text-xs font-black tabular-nums ${lead === null ? "text-fg-muted" : getPlayerTurnStyle(lead).label}`}
                      aria-label={`${seatName(bottomSeat)}から見た差 ${diffText(d)}`}
                    >
                      {diffText(d)}
                    </span>
                  </div>
                  {actor !== null ? (
                    <button
                      type="button"
                      onClick={() => placeOnField(f)}
                      disabled={!canTap}
                      aria-label={
                        selected !== null
                          ? `${FIELD_NAMES[f]}の場に${selected}を置く`
                          : fieldDraftCard !== null
                            ? `${FIELD_NAMES[f]}の場の${fieldDraftCard}を手札に戻す`
                            : `${FIELD_NAMES[f]}の場`
                      }
                      className={`min-h-11 rounded-lg px-1 py-0.5 transition motion-reduce:transition-none ${CELL_FOCUS_CLASS} ${
                        selected !== null ? "bg-accent/10 ring-2 ring-inset ring-accent/70" : ""
                      } disabled:cursor-default`}
                    >
                      {bottomSide}
                    </button>
                  ) : (
                    <div className="px-1 py-0.5">{bottomSide}</div>
                  )}
                </div>
              );
            })}
          </div>
          {actor === null ? <SideLabel seat={bottomSeat} name={seatName(bottomSeat)} position="下" /> : null}
        </div>

        <div className="space-y-2">
          <RemainingCards seat={topSeat} name={seatName(topSeat)} cards={state.hands[topSeat]} />
          {actor === null ? <RemainingCards seat={bottomSeat} name={seatName(bottomSeat)} cards={state.hands[bottomSeat]} /> : null}

          {actor !== null ? (
            <>
              <div className="grid grid-cols-5 gap-1 sm:grid-cols-9" role="group" aria-label={`${seatName(actor)}の札`}>
                {CARD_VALUES.filter((c) => hand.includes(c)).map((c) => {
                  const placed = draft.includes(c);
                  const active = selected === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => pickCard(c)}
                      disabled={sending}
                      aria-pressed={active}
                      aria-label={placed ? `${c}の札（場に置いた。選ぶと置き換え）` : `${c}の札`}
                      className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg border font-display text-xl font-black tabular-nums transition motion-reduce:transition-none ${CELL_FOCUS_CLASS} ${
                        active
                          ? "border-accent bg-accent-strong text-white"
                          : placed
                            ? "border-dashed border-surface-border bg-transparent text-fg-subtle"
                            : "border-surface-border bg-surface-overlay text-fg hover:border-accent/60"
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
              <div className={BOARD_ACTIONS_CLASS}>
                <button
                  type="button"
                  disabled={placedCount < FIELD_COUNT || sending}
                  onClick={() => confirm(actor)}
                  className="btn-primary btn-md min-h-11 w-full"
                >
                  {placedCount < FIELD_COUNT ? `3つの場に置く（あと${FIELD_COUNT - placedCount}枚）` : "確定して伏せる"}
                </button>
              </div>
            </>
          ) : revealPause ? (
            <div className={BOARD_ACTIONS_CLASS}>
              <button type="button" onClick={() => setRevealAck(revealKey)} className="btn-primary btn-lg w-full">
                {state.round + 1}回目へ
              </button>
            </div>
          ) : state.step === "battle-end" ? (
            <div className={BOARD_ACTIONS_CLASS}>
              <button type="button" onClick={goNextBattle} className="btn-primary btn-lg w-full">
                次の戦へ
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

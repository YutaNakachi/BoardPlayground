"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import styles from "@/components/play/three-fields/fields.module.css";
import { usePlayPage } from "@/components/play/PlayPageContext";
import { usePlaySetupNavigation } from "@/components/play/usePlaySetupNavigation";
import { HandoffGate } from "@/components/play/shared/HandoffGate";
import { CpuDifficultyPicker } from "@/components/play/shared/CpuDifficultyPicker";
import { OnlineSetupPanel } from "@/components/play/shared/OnlineSetupPanel";
import { PlaySetupSection } from "@/components/play/shared/PlaySetupCard";
import type { LocalMatchSetupKind } from "@/components/play/shared/PlayModeLocalMatchTabs";
import { ResultPanel } from "@/components/play/shared/ResultPanel";
import { TurnBanner } from "@/components/play/shared/TurnBanner";
import { BOARD_ACTIONS_CLASS, CELL_FOCUS_CLASS, PLAY_STACK_CLASS, boardFrameClass } from "@/components/play/shared/board-ui";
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
  draft = false,
  flip = false,
}: {
  value: number | null;
  seat: FieldsPlayer;
  hidden?: boolean;
  draft?: boolean;
  flip?: boolean;
}) {
  const box = "flex h-6 w-full max-w-14 items-center justify-center rounded-md";
  if (hidden) {
    return <span className={`${box} border ${playerPieceClasses(seat)} ${styles.back}`} aria-label="伏せた札" />;
  }
  if (value === null) {
    return <span className={`${box} border border-dashed border-surface-border/80`} aria-hidden />;
  }
  return (
    <span
      className={`${box} border bg-fg font-display text-sm font-black tabular-nums text-surface-base shadow-sm ${
        draft ? `ring-2 ring-offset-1 ring-offset-surface-base ${getPlayerTurnStyle(seat).pieceRing} ${styles.drop}` : ""
      } ${getPlayerTurnStyle(seat).surfaceBorder} ${flip ? styles.flip : ""}`}
    >
      {value}
    </span>
  );
}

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
    if (r < rows.length) return <SlotCard key={r} seat={seat} value={rows[r]![field]!} flip={flipRound === r} />;
    if (r === rows.length && state.step === "place") {
      if (draft) return <SlotCard key={r} seat={seat} value={draft[field]} draft={draft[field] !== null} />;
      if (pending) return <SlotCard key={r} seat={seat} value={pending[field]} hidden={!showPending} />;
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

function OwnerBadge({ owner, name }: { owner: FieldOwner; name: (s: FieldsPlayer) => string }) {
  if (owner === null) {
    return (
      <span className={`rounded-full border border-surface-border bg-surface-overlay px-2 text-[11px] font-bold text-fg-muted ${styles.won}`}>
        同点
      </span>
    );
  }
  const style = getPlayerTurnStyle(owner);
  return (
    <span className={`rounded-full border px-2 text-[11px] font-bold ${style.border} ${style.bg} ${style.label} ${styles.won}`}>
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

export function ThreeFieldsGame() {
  const { recordLocalPlay, playMode, setPlayMode } = usePlayPage();
  const [mode, setMode] = useState<PlayMode>("local");
  const [phase, setPhase] = useState<LocalPhase>("setup");
  const [difficulty, setDifficulty] = useState<CpuDifficulty>("normal");
  const [state, setState] = useState<ThreeFieldsState | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [selected, setSelected] = useState<number | null>(null);
  /** 同じ画面の2人対戦で、端末を渡したあとに開始を押した「戦-回-席」 */
  const [handoff, setHandoff] = useState<string | null>(null);
  /** 同じ画面の2人対戦で、表にした結果を見て次へ進んだ「戦-回」 */
  const [revealAck, setRevealAck] = useState<string | null>(null);

  const cpu = playMode.mode === "cpu";
  const humanSeat: FieldsPlayer = 0;
  const cpuSeat: FieldsPlayer = 1;

  const backToSetup = useCallback(() => {
    setPhase("setup");
    setState(null);
    setMode("local");
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);
  usePlaySetupNavigation(phase === "setup", backToSetup);

  const startLocal = useCallback(
    (kind: LocalMatchSetupKind) => {
      recordLocalPlay();
      setPlayMode(kind === "cpu" ? { mode: "cpu", humanSeat: 0 } : { mode: "local" });
      setState(createThreeFields());
      setDraft(EMPTY_DRAFT);
      setSelected(null);
      setHandoff(null);
      setRevealAck(null);
      setPhase("playing");
    },
    [recordLocalPlay, setPlayMode]
  );

  // CPU は人間とは独立に、戦・回ごとに1回だけ置き方を決める。渡すのは公開情報だけ
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const cpuKey =
    cpu && phase === "playing" && state?.step === "place" && state.pending[cpuSeat] === null
      ? `${state.battle}-${state.round}-${difficulty}`
      : null;
  useEffect(() => {
    if (cpuKey === null) return;
    const keyOf = (s: ThreeFieldsState) => `${s.battle}-${s.round}-${difficulty}`;
    const timer = window.setTimeout(() => {
      const cur = stateRef.current;
      if (!cur || keyOf(cur) !== cpuKey) return;
      const placement = chooseThreeFieldsPlacement(publicView(cur, cpuSeat), difficulty);
      setState((latest) => {
        if (!latest || keyOf(latest) !== cpuKey || latest.step !== "place" || latest.pending[cpuSeat] !== null) return latest;
        return submitPlacement(latest, cpuSeat, placement) ?? latest;
      });
    }, cpuThinkDelayMs(difficulty));
    return () => window.clearTimeout(timer);
  }, [cpuKey, difficulty, cpuSeat]);

  const confirm = useCallback(
    (seat: FieldsPlayer) => {
      if (!state || draft.some((c) => c === null)) return;
      const next = submitPlacement(state, seat, draft as number[]);
      if (!next) return;
      setState(next);
      setDraft(EMPTY_DRAFT);
      setSelected(null);
    },
    [state, draft]
  );

  const goNextBattle = useCallback(() => {
    if (!state) return;
    const next = nextBattle(state);
    if (next) setState(next);
  }, [state]);

  if (phase === "setup") {
    return (
      <OnlineSetupPanel
        title="三つ場取り"
        description={SETUP_DESCRIPTION}
        mode={mode}
        onModeChange={setMode}
        onlineSupported={false}
        onCreateRoom={() => {}}
        onJoinRoom={() => {}}
        onStartLocal={startLocal}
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

  if (!state) return null;

  const seatName = (seat: FieldsPlayer) => (cpu ? (seat === humanSeat ? "あなた" : "CPU") : localSeatLabel(seat));
  const over = state.step === "over";
  const revealKey = `${state.battle}-${state.round}`;
  /** 同じ画面の2人対戦で、表にした直後の確認中 */
  const revealPause =
    !cpu && state.step === "place" && state.round > 0 && state.pending[0] === null && state.pending[1] === null && revealAck !== revealKey;
  // 置く人：同じ画面ならピンク→ブルーの順。CPU 対戦では人間だけ
  const actor: FieldsPlayer | null =
    state.step !== "place" || revealPause
      ? null
      : cpu
        ? state.pending[humanSeat] === null
          ? humanSeat
          : null
        : state.pending[0] === null
          ? 0
          : state.pending[1] === null
            ? 1
            : null;
  // 置く人がいないとき：CPU 対戦は人間、同じ画面では直前に確定して端末を持っているブルーを下側に保つ
  const bottomSeat: FieldsPlayer = actor ?? (cpu ? humanSeat : 1);
  const topSeat = other(bottomSeat);

  if (!cpu && actor !== null && handoff !== `${revealKey}-${actor}`) {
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
  const flipRound = state.round > 0 ? state.round - 1 : null;
  const totalsBottom = fieldTotals(state.revealed[bottomSeat]);
  const totalsTop = fieldTotals(state.revealed[topSeat]);
  const placeOnField = (field: number) => {
    if (actor === null) return;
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
    if (actor === null) return;
    setSelected((cur) => (cur === card ? null : card));
  };

  const placedCount = draft.filter((c) => c !== null).length;
  const waitingCpu = cpu && state.step === "place" && state.pending[humanSeat] !== null && state.pending[cpuSeat] === null;

  const action = (() => {
    if (state.step === "battle-end" && result) return battleText(result, seatName);
    if (over) return undefined;
    if (revealPause) return `${state.round}回目を表にした`;
    if (waitingCpu) return "CPUが置き方を考えています…";
    if (actor === null) return undefined;
    if (selected !== null) return `${selected}の札を置く場を選ぶ`;
    if (placedCount === FIELD_COUNT) return "置き直すか、確定する";
    return "札を選び、場を選んで伏せる";
  })();

  const bannerSeat: FieldsPlayer = actor ?? (result?.winner ?? (waitingCpu ? cpuSeat : 0));
  const bannerLabel =
    actor !== null
      ? seatName(actor)
      : state.step === "battle-end"
        ? "結果"
        : waitingCpu
          ? "CPU"
          : "公開";

  const hand = actor !== null ? state.hands[actor] : state.hands[bottomSeat];

  return (
    <div className={PLAY_STACK_CLASS}>
      {over ? (
        <ResultPanel
          variant="inline"
          winners={winner === null ? [0, 1] : [winner]}
          winnersLabel={winner === null ? undefined : seatName(winner)}
          draw={winner === null}
          onReplay={backToSetup}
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
          myTurn={cpu ? actor !== null : undefined}
          playerIndex={bannerSeat}
          playerLabel={bannerLabel}
          showTurnPhrase={actor !== null || waitingCpu}
          stats={state.step === "place" ? `${state.round + 1}回目／${ROUNDS_PER_BATTLE}回` : `第${state.battle + 1}戦`}
          action={action}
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
              const canTap = actor !== null && (selected !== null || fieldDraftCard !== null);
              const bottomSide = (
                <FieldSide
                  seat={bottomSeat}
                  field={f}
                  state={state}
                  bottom
                  showPending={cpu || over}
                  draft={actor !== null ? draft : null}
                  flipRound={flipRound}
                />
              );
              return (
                <div
                  key={f}
                  className="flex flex-col items-stretch gap-1 rounded-xl border border-surface-border bg-surface-base/60 p-1"
                >
                  <div className="px-1">
                    <FieldSide seat={topSeat} field={f} state={state} bottom={false} showPending={over} draft={null} flipRound={flipRound} />
                  </div>
                  <div className="flex min-h-6 items-center justify-center gap-1 border-y border-surface-border/70 py-0.5">
                    <span className="text-[11px] font-bold text-fg-muted">{FIELD_NAMES[f]}</span>
                    {result ? <OwnerBadge owner={result.fieldOwners[f] ?? null} name={seatName} /> : null}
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
                  disabled={placedCount < FIELD_COUNT}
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

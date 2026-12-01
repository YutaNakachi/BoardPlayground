"use client";

import type { CSSProperties } from "react";
import { ELEMENT_LABEL } from "@/lib/play/limited-element/labels";
import {
  ELEMENT_KINDS,
  type ElementHand,
  type ElementKind,
  type LimitedElementState,
  type PlayerId,
  type RevealRecord,
} from "@/lib/play/limited-element";
import { getPlayerTurnStyle } from "@/lib/player-colors";

type Props = {
  state: LimitedElementState;
  board: ElementHand;
  seatLabel: (seat: PlayerId) => string;
  humanSeat: PlayerId;
  revealing: boolean;
  revealed: boolean;
  starTransfer: boolean;
};

function StarRow({
  count,
  pop,
  dimmed,
}: {
  count: number;
  pop?: boolean;
  dimmed?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-center gap-1 ${dimmed ? "opacity-40" : ""}`}
      aria-label={`星${count}`}
    >
      {Array.from({ length: Math.max(count, 0) }, (_, i) => (
        <span
          key={i}
          className={`inline-block h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.7)] ${
            pop ? "le-star-pop" : ""
          }`}
        />
      ))}
      {count === 0 ? (
        <span className="text-xs text-fg-subtle">星0</span>
      ) : null}
    </div>
  );
}

function FaceCard({
  kind,
  faceDown,
  outcome,
  label,
}: {
  kind: ElementKind | null;
  faceDown: boolean;
  outcome?: "win" | "lose" | "tie" | null;
  label: string;
}) {
  const outcomeClass =
    outcome === "win" ? "le-win" : outcome === "lose" ? "le-lose" : "";
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-xs text-fg-muted">{label}</span>
      <div
        className={`le-drop flex h-24 w-[4.5rem] items-center justify-center rounded-xl border border-surface-border bg-surface-overlay sm:h-28 sm:w-24 ${outcomeClass}`}
      >
        {faceDown || !kind ? (
          <div className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-surface-raised to-surface-base">
            <span className="text-xs font-semibold tracking-widest text-fg-subtle">
              ???
            </span>
          </div>
        ) : (
          <div className="le-flip flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl bg-surface-raised px-1">
            <span className="text-lg font-extrabold text-fg sm:text-xl">
              {ELEMENT_LABEL[kind]}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function revealOutcomes(
  reveal: RevealRecord | null,
  pair: { a: PlayerId; b: PlayerId } | null,
  revealed: boolean
): { a: "win" | "lose" | "tie" | null; b: "win" | "lose" | "tie" | null } {
  if (!revealed || !reveal || !pair) return { a: null, b: null };
  if (reveal.winner === null) return { a: "tie", b: "tie" };
  return {
    a: reveal.winner === pair.a ? "win" : "lose",
    b: reveal.winner === pair.b ? "win" : "lose",
  };
}

export function LimitedElementBoard({
  state,
  board,
  seatLabel,
  humanSeat,
  revealing,
  revealed,
  starTransfer,
}: Props) {
  const pair = state.activePair;
  const outcomes = revealOutcomes(
    state.lastReveal && revealed ? state.lastReveal : null,
    pair && state.lastReveal ? state.lastReveal.pair : pair,
    revealed
  );

  const showPair = pair ?? state.lastReveal?.pair ?? null;
  const playFor = (seat: PlayerId): ElementKind | null => {
    if (revealed && state.lastReveal) {
      const { pair: p, plays } = state.lastReveal;
      if (p.a === seat) return plays[0];
      if (p.b === seat) return plays[1];
    }
    if (state.commits[seat] !== undefined) {
      return revealing && !revealed ? null : state.commits[seat]!;
    }
    return null;
  };
  const faceDownFor = (seat: PlayerId): boolean => {
    if (revealed) return false;
    return state.commits[seat] !== undefined || revealing;
  };
  const showSlot = (seat: PlayerId): boolean =>
    Boolean(state.commits[seat] !== undefined || (revealed && state.lastReveal));

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-surface-border bg-surface-raised/90 p-3 sm:p-4">
        <p className="text-center text-xs font-medium tracking-wide text-fg-muted">
          公開・残り枚数
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {ELEMENT_KINDS.map((kind) => (
            <div
              key={kind}
              className="rounded-xl border border-surface-border bg-surface-overlay/80 px-2 py-2 text-center"
            >
              <p className="text-[11px] text-fg-subtle">{ELEMENT_LABEL[kind]}</p>
              <p className="text-lg font-bold tabular-nums text-fg sm:text-xl">
                {board[kind]}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-surface-border bg-surface-raised/90 p-3 sm:p-4">
        <p className="text-center text-xs font-medium tracking-wide text-fg-muted">
          星
        </p>
        <div
          className={`mt-2 grid gap-2 ${
            state.players.length > 2 ? "grid-cols-2" : "grid-cols-2"
          }`}
        >
          {state.players.map((player, seat) => {
            const style = getPlayerTurnStyle(seat);
            const highlight = seat === humanSeat ? `ring-1 ${style.sectionRing}` : "";
            return (
              <div
                key={seat}
                className={`rounded-xl border px-2 py-2 ${style.surfaceBorder} ${style.surface} ${highlight} ${
                  player.eliminated ? "opacity-50" : ""
                }`}
              >
                <p className={`text-center text-xs font-medium ${style.label}`}>
                  {seatLabel(seat as PlayerId)}
                  {player.eliminated ? "（脱落）" : ""}
                </p>
                <div className="mt-1">
                  <StarRow
                    count={player.stars}
                    pop={
                      starTransfer &&
                      state.lastReveal?.winner === seat
                    }
                    dimmed={player.eliminated}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {state.mode === "table" && state.byeSeat !== null ? (
          <p className="mt-2 text-center text-xs text-fg-subtle">
            休み：{seatLabel(state.byeSeat)}
          </p>
        ) : null}
      </div>

      <div className="rounded-2xl border border-surface-border bg-surface-raised/90 p-3 sm:p-4">
        <p className="text-center text-xs font-medium tracking-wide text-fg-muted">
          勝負の場
        </p>
        {showPair ? (
          <div className="relative mt-3 flex items-end justify-center gap-6 sm:gap-10">
            {starTransfer &&
            state.lastReveal &&
            state.lastReveal.winner !== null &&
            state.lastReveal.loser !== null ? (
              <span
                className="le-star-fly pointer-events-none absolute left-1/2 top-1/3 z-10 h-3 w-3 rounded-full bg-amber-300"
                style={
                  {
                    "--le-dx":
                      state.lastReveal.winner === showPair.a ? "-48px" : "48px",
                    "--le-dy": "-12px",
                  } as CSSProperties
                }
                aria-hidden
              />
            ) : null}
            {([showPair.a, showPair.b] as const).map((seat, index) => {
              const outcome =
                index === 0
                  ? outcomes.a
                  : outcomes.b;
              const show = showSlot(seat) || revealing || revealed;
              return show ? (
                <FaceCard
                  key={seat}
                  kind={playFor(seat)}
                  faceDown={faceDownFor(seat) && !revealed}
                  outcome={revealed ? outcome : null}
                  label={seatLabel(seat)}
                />
              ) : (
                <div
                  key={seat}
                  className="flex h-24 w-[4.5rem] flex-col items-center justify-center rounded-xl border border-dashed border-surface-border text-xs text-fg-subtle sm:h-28 sm:w-24"
                >
                  {seatLabel(seat)}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-center text-sm text-fg-subtle">待ち…</p>
        )}
        {revealed && state.lastReveal ? (
          <p className="mt-3 text-center text-sm text-fg">
            {state.lastReveal.winner === null
              ? "あいこ"
              : `${seatLabel(state.lastReveal.winner)}の勝ち · 星を獲得`}
          </p>
        ) : null}
      </div>
    </div>
  );
}

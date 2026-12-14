import type { CSSProperties } from "react";
import { ELEMENT_LABEL, ELEMENT_LABEL_EN } from "@/lib/play/limited-element/labels";
import { useEnglish } from "@/hooks/useEnglish";
import {
  ELEMENT_KINDS,
  type ElementHand,
  type LimitedElementState,
  type PlayerId,
  type PlayerSnapshot,
} from "@/lib/play/limited-element";
import { ElementCard, StarBadge } from "./ElementCard";

const DIGITS = [
  "01110100011000110001100011000101110",
  "00100011000010000100001000010001110",
  "01110100010000100010001000100011111",
  "11110000010000101110000010000111110",
  "00010001100101010010111110001000010",
  "11111100001000011110000010000111110",
  "01110100001000011110100011000101110",
  "11111000010001000100010000100001000",
  "01110100011000101110100011000101110",
  "01110100011000101111000010000101110",
];

function LedNumber({ value, decreased }: { value: number; decreased: boolean }) {
  const en = useEnglish();
  return (
    <svg
      role="img"
      aria-label={en ? `${value} cards` : `${value}枚`}
      viewBox="0 0 23 14"
      className={`le-led-digits ${decreased ? "le-led-decrease" : ""}`}
    >
      {String(value).padStart(2, "0").split("").map((digit, column) =>
        [...DIGITS[Number(digit)]].map((on, index) => (
          <circle
            key={column * 35 + index}
            cx={2 + column * 11 + (index % 5) * 2}
            cy={1 + Math.floor(index / 5) * 2}
            r=".76"
            opacity={on === "1" ? 1 : .12}
          />
        ))
      )}
    </svg>
  );
}

type Props = {
  state: Omit<LimitedElementState, "players" | "commits" | "selectingSeat" | "maxRounds" | "round"> & {
    players: (Omit<PlayerSnapshot, "hand"> & { hand?: ElementHand })[];
    commits?: LimitedElementState["commits"];
  };
  onlineReady?: readonly boolean[];
  board: ElementHand;
  previousBoard: ElementHand | null;
  seatLabel: (seat: PlayerId) => string;
  revealing: boolean;
  revealed: boolean;
  settled: boolean;
  starTransfer: boolean;
};

export function LimitedElementBoard({
  state, board, previousBoard, seatLabel, revealing, revealed, settled, starTransfer,
  onlineReady,
}: Props) {
  const en = useEnglish();
  const finished = state.phase === "game-over";
  const reveal = settled || finished ? state.lastReveal : null;
  const pair = state.activePair ?? reveal?.pair;
  const table = state.mode === "table";
  const seatPoints = table
    ? [[23, 15], [77, 15], [23, 85], [77, 85]]
    : [[19, 50], [81, 50]];
  const from = reveal?.loser != null ? seatPoints[reveal.loser] : null;
  const to = reveal?.winner != null ? seatPoints[reveal.winner] : null;
  const humanResult = state.result?.human;
  const verdict = en
    ? humanResult
      ? humanResult.eliminated ? "Out" : humanResult.survived ? "Survived" : "Still in (under 3 stars)"
      : state.result?.draw ? "Draw"
        : state.result?.winners.map((seat) => `${seatLabel(seat)} wins`).join(" & ")
    : humanResult
      ? humanResult.eliminated ? "脱落" : humanResult.survived ? "生き残り" : "生存（星3つ未満）"
      : state.result?.draw ? "引き分け"
        : state.result?.winners.map((seat) => `${seatLabel(seat)}の${onlineReady ? "勝ち" : "勝利"}`).join("・");

  return (
    <div className="space-y-2">
      <section className="le-led" aria-label={en ? "Cards left in play" : "公開・残り枚数"}>
        <span className="le-led-title">{en ? "Cards left" : "公開残数"}</span>
        {ELEMENT_KINDS.map((kind) => (
          <div key={kind} className="le-led-cell">
            <span>{en ? ELEMENT_LABEL_EN[kind] : ELEMENT_LABEL[kind]}</span>
            <LedNumber key={board[kind]} value={board[kind]} decreased={previousBoard !== null && board[kind] < previousBoard[kind]} />
          </div>
        ))}
      </section>

      <div className={`le-table ${table ? "le-table-four" : ""}`}>
        <svg aria-hidden="true" className="le-pair-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
          {state.pendingPairs.map(({ a, b }) => (
            <line key={`${a}-${b}`} x1={seatPoints[a][0]} y1={seatPoints[a][1]} x2={seatPoints[b][0]} y2={seatPoints[b][1]} className="le-pair-pending" />
          ))}
          {state.activePair && (
            <line x1={seatPoints[state.activePair.a][0]} y1={seatPoints[state.activePair.a][1]} x2={seatPoints[state.activePair.b][0]} y2={seatPoints[state.activePair.b][1]} className="le-pair-active" />
          )}
        </svg>
        {state.players.map((player, index) => {
          const seat = index as PlayerId;
          const [x, y] = seatPoints[seat];
          const active = state.activePair?.a === seat || state.activePair?.b === seat;
          const total = player.hand ? ELEMENT_KINDS.reduce((sum, kind) => sum + (player.hand?.[kind] ?? 0), 0) : null;
          return (
            <div
              key={seat}
              className="le-seat"
              data-active={active}
              data-eliminated={player.eliminated}
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span>{seatLabel(seat)}{player.eliminated ? (en ? " · out" : "・脱落") : state.byeSeat === seat ? (en ? " · bye" : "・休み") : ""}</span>
              <span className="le-seat-stars"><StarBadge /> <span>{en ? `${player.stars}` : `星${player.stars}`}</span></span>
              {total !== null && <span className="le-seat-total">{en ? `${total} cards` : `残り${total}枚`}</span>}
            </div>
          );
        })}

        <div className="le-field" aria-label={en ? "Showdown area" : "勝負の場"}>
          {pair && ([pair.a, pair.b] as const).map((seat, index) => {
            const committed = onlineReady?.[seat] ?? (state.commits?.[seat] !== undefined);
            // 公開時刻までカードの種類を描画に渡さない。
            const kind = finished ? reveal?.plays[index] : revealed
              ? onlineReady ? state.lastReveal?.plays[index] : state.commits?.[seat]
              : undefined;
            const outcome = reveal?.winner === seat ? "le-win" : reveal?.loser === seat ? "le-lose" : "";
            return (
              <div key={seat} className="le-field-entry">
                <div className={`le-slot ${outcome}`}>
                  {(committed || kind) && (
                    <div className={`le-slot-card ${revealing && !revealed ? "le-turn-back" : ""} ${revealed ? "le-turn-front" : ""}`}>
                      <ElementCard kind={kind} />
                    </div>
                  )}
                </div>
                <span>{seatLabel(seat)}</span>
              </div>
            );
          })}
        </div>

        {starTransfer && from && to && (
          <div className="le-star-flight" style={{
            "--from-x": `${from[0]}%`, "--from-y": `${from[1]}%`,
            "--to-x": `${to[0]}%`, "--to-y": `${to[1]}%`,
          } as CSSProperties}><StarBadge /></div>
        )}
        {finished && verdict && <p className="le-verdict"><StarBadge />{verdict}</p>}
      </div>
    </div>
  );
}

import {
  createRace,
  declareMove,
  judge,
  judgeOf,
  moverOf,
  nextTurn,
  type Judgement,
  type RacePlay,
  type RacePlayer,
  type RaceState,
  type RaceStep,
} from "@/lib/play/declare-race";
import type { MoveAdapter, MovePayload } from "../move-types";

/** 相手から見える形の宣言記録。信じて伏せたままの札は null */
export type DeclareRacePublicPlay = Omit<RacePlay, "card"> & { card: number | null };

export type DeclareRaceOnlineState = {
  phase: "playing" | "game-over";
  turn: number;
  first: RacePlayer;
  step: RaceStep;
  /** いま操作する席（宣言・判定・次の手番へ）。終局後は null */
  current: RacePlayer | null;
  positions: [number, number];
  handCounts: [number, number];
  cycles: [number, number];
  /** 判定待ちの宣言（札の中身は含めない） */
  pendingDeclared: number | null;
  history: DeclareRacePublicPlay[];
  winner: RacePlayer | null;
  /** 投影時だけ入る自分の手札 */
  myHand?: number[];
  /** 投影時だけ入る、自分が伏せた判定待ちの札 */
  myPendingCard?: number;
};

export type DeclareRaceSecrets = { race: RaceState };

const JUDGEMENTS: readonly Judgement[] = ["believe", "doubt"];

function actorOf(race: RaceState): RacePlayer | null {
  if (race.step === "declare") return moverOf(race);
  if (race.step === "judge" || race.step === "reveal") return judgeOf(race);
  return null;
}

// 札の中身は room_secrets にだけ置く。終局後はローカル版と同じく伏せ札も公開する。
function split(race: RaceState): { state: DeclareRaceOnlineState; secrets: DeclareRaceSecrets } {
  const over = race.step === "over";
  return {
    state: {
      phase: over ? "game-over" : "playing",
      turn: race.turn,
      first: race.first,
      step: race.step,
      current: actorOf(race),
      positions: [...race.positions],
      handCounts: [race.hands[0].length, race.hands[1].length],
      cycles: [...race.cycles],
      pendingDeclared: race.pending?.declared ?? null,
      history: race.history.map((p) => ({ ...p, card: over || p.judgement === "doubt" ? p.card : null })),
      winner: race.winner,
    },
    secrets: { race },
  };
}

export function initialDeclareRaceOnline(first: RacePlayer = 0) {
  return split(createRace(first));
}

export const declareRaceAdapter: MoveAdapter = {
  create: ({ firstPlayer }) => initialDeclareRaceOnline(firstPlayer).state,
};

export function parseDeclareRaceSecrets(payload: unknown): DeclareRaceSecrets {
  if (payload && typeof payload === "object" && "race" in payload) {
    const race = (payload as { race: unknown }).race;
    if (race && typeof race === "object" && "hands" in race && "history" in race) {
      return payload as DeclareRaceSecrets;
    }
  }
  throw new Error("Invalid declare-race secrets");
}

export function projectDeclareRace(
  state: DeclareRaceOnlineState,
  secrets: DeclareRaceSecrets | null,
  seat: number,
): DeclareRaceOnlineState {
  const { myHand: _hand, myPendingCard: _pending, ...publicView } = state;
  if ((seat !== 0 && seat !== 1) || !secrets) return publicView;
  const { race } = secrets;
  const history = publicView.history.map((p, i) =>
    p.player === seat && p.card === null ? { ...p, card: race.history[i]?.card ?? null } : p
  );
  const ownPending = race.pending && moverOf(race) === seat ? { myPendingCard: race.pending.card } : {};
  return { ...publicView, history, myHand: [...race.hands[seat]], ...ownPending };
}

function isCardValue(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6;
}

export function applyDeclareRaceOnlineMove(
  state: DeclareRaceOnlineState,
  secrets: DeclareRaceSecrets,
  seat: number,
  move: MovePayload,
): ReturnType<typeof split> | { error: string } {
  if (seat !== 0 && seat !== 1) return { error: "この対局には参加していません" };
  if (!move || typeof move !== "object") return { error: "手の形式が正しくありません" };
  const { race } = secrets;
  if (state.phase !== "playing" || race.step === "over") return { error: "対戦は終了しています" };
  if (actorOf(race) !== seat) return { error: "自分の手番ではありません" };

  if (move.type === "declare-race-declare") {
    if (race.step !== "declare") return { error: "いまは宣言できません" };
    if (!isCardValue(move.card)) return { error: "カードは1〜6から選んでください" };
    if (!isCardValue(move.declared)) return { error: "宣言は1〜6の数にしてください" };
    if (!race.hands[seat].includes(move.card)) return { error: "そのカードは手札にありません" };
    const next = declareMove(race, move.card, move.declared);
    return next ? split(next) : { error: "その宣言はできません" };
  }
  if (move.type === "declare-race-judge") {
    if (race.step !== "judge") return { error: "いまは判定できません" };
    if (!JUDGEMENTS.includes(move.judgement)) return { error: "信じるか疑うかを選んでください" };
    const next = judge(race, move.judgement);
    return next ? split(next) : { error: "いまは判定できません" };
  }
  if (move.type === "declare-race-next") {
    if (race.step !== "reveal") return { error: "いまは次の手番へ進めません" };
    const next = nextTurn(race);
    return next ? split(next) : { error: "いまは次の手番へ進めません" };
  }
  return { error: "この対戦では使えない操作です" };
}

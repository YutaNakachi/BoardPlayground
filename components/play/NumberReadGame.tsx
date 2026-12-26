"use client";

import { useCallback, useEffect, useState } from "react";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { usePlayStats } from "@/components/PlayStatsProvider";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { OnlineRoomGate, shouldShowOnlineRoomGate } from "./shared/OnlineRoomGate";
import { OnlineSetupPanel } from "./shared/OnlineSetupPanel";
import { useEnglish } from "@/hooks/useEnglish";
import { selectableClass } from "@/lib/chip-styles";
import { getGameBySlug } from "@/lib/games";
import {
  advance, commit, currentSeat, startMatch,
  type Match, type Move, type Player, type Result,
} from "@/lib/play/number-read";
import { usePlayPage } from "./PlayPageContext";
import { usePlaySetupNavigation } from "./usePlaySetupNavigation";
import { useScrollToTopOnChange } from "@/hooks/useScrollToTopOnChange";
import { PlayModeLocalOnlineTabs } from "./shared/PlayModeLocalOnlineTabs";
import { PlaySetupCard, PlaySetupSection, setupPillClass } from "./shared/PlaySetupCard";
import { ResultPanel } from "./shared/ResultPanel";
import { TurnBanner } from "./shared/TurnBanner";
import { Scale, VotePanel } from "./number-read/Simulator";

const panel = "rounded-2xl border border-surface-border bg-surface-raised p-4";
const nameOf = (p: Pick<Player, "id" | "cpu">) => `${p.cpu ? "CPU " : "P"}${p.id + 1}`;
const cardStyle = "flex h-20 w-14 flex-col items-center justify-center rounded-lg border font-display text-2xl font-extrabold shadow-lg";

function NumberCard({ value }: { value: number }) {
  return (
    <span className={`${cardStyle} border-amber-300/50 bg-gradient-to-br from-amber-300/20 to-surface-base text-amber-200`}>
      <span aria-hidden className="text-xs">♦</span>{value}<span aria-hidden className="text-xs">♦</span>
    </span>
  );
}

type Online = ReturnType<typeof useOnlineRoom>;

function Setup({ start, online }: { online: Online; start: (count: number, finalOnly: boolean) => void }) {
  const en = useEnglish();
  const [finalOnly, setFinalOnly] = useState(false);
  const { playMode, setPlayMode } = usePlayPage();
  const { onlineEnabled, backendLoading } = usePlayStats();
  const remote = onlineEnabled && playMode.mode === "online";
  const [localCount, setLocalCount] = useState(1);
  const [roomCount, setRoomCount] = useState(2);
  const count = remote ? roomCount : localCount;
  const min = remote ? 2 : 1;
  const size = finalOnly ? 2 : 5;
  const title = en ? "Read the Room" : "平均の裏側";
  const description = en
    ? "Pick a number from 0 to 100. Aim for 80% of the average of all six votes, including the cards."
    : "カードも1枚1票。相手の考えを読んで0〜100の数字を選び、6票の平均の8割を狙おう。";
  const settings = (
    <>
      <PlaySetupSection
        label={en ? "Mode" : "モード"}
        hint={finalOnly
          ? (en ? "One bluff each. First to two wins." : "ブラフは1人1回。先に2勝で優勝")
          : (en ? "Two lives each. The last two face off." : "ライフは2つ。残り2人で決勝へ")}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {[false, true].map(duel => (
            <button key={String(duel)} type="button" aria-pressed={finalOnly === duel}
              className={setupPillClass(finalOnly === duel)}
              onClick={() => { setFinalOnly(duel); if (duel) { setLocalCount(n => Math.min(n, 2)); setRoomCount(2); } }}>
              {duel ? (en ? "Final only" : "決勝だけ") : (en ? "Full match" : "5人戦")}
            </button>
          ))}
        </div>
      </PlaySetupSection>
      <PlaySetupSection
        label={remote ? (en ? "Players in the room" : "部屋の募集人数") : (en ? "Players sharing this device" : "この端末で遊ぶ人数")}
        hint={count === size
          ? remote ? (en ? "Everyone plays on their own device" : "各自の端末で遊びます")
            : (en ? "Pass the device between turns" : "手番ごとに端末を渡して遊びます")
          : (en ? `Human × ${count} · CPU × ${size - count}` : `参加者 ${count}人 ＋ CPU ${size - count}人`)}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {Array.from({ length: size - min + 1 }, (_, i) => i + min).map(n => (
            <button key={n} type="button" aria-pressed={count === n} onClick={() => remote ? setRoomCount(n) : setLocalCount(n)}
              className={`min-w-11 !px-2 sm:!px-5 ${setupPillClass(count === n)}`}>
              {en ? n : `${n}人`}
            </button>
          ))}
        </div>
      </PlaySetupSection>
    </>
  );
  if (remote) return (
    <OnlineSetupPanel title={title} description={description} mode="online"
      onModeChange={mode => setPlayMode({ mode })} onlineSupported
      onCreateRoom={name => online.handleCreate(name, { playerCount: roomCount, finalOnly })}
      onJoinRoom={online.handleJoin} onStartLocal={() => start(localCount, finalOnly)}
      initialJoinCode={online.joinCodeFromUrl} loading={online.loading} error={online.error}
      createExtra={<div className="flex flex-col items-center gap-5">{settings}</div>} />
  );
  return (
    <PlaySetupCard title={title} description={description}>
      <PlayModeLocalOnlineTabs mode="local" onlineSupported={onlineEnabled} onlineCapable
        onlineStatusLoading={backendLoading} onModeChange={mode => setPlayMode({ mode })} />
      {settings}
      <button type="button" className="btn-primary btn-lg" onClick={() => start(count, finalOnly)}>
        {en ? "Start game" : "ゲーム開始"}
      </button>
    </PlaySetupCard>
  );
}

function ChooseCard({ hand, canLie, send }: { hand: number[]; canLie: boolean; send: (m: Move) => void }) {
  const en = useEnglish();
  const [value, setValue] = useState(hand[0]);
  const [lie, setLie] = useState(false);
  const high = (value > 50) !== lie;
  const claim = high ? (en ? "High" : "大札") : (en ? "Low" : "小札");
  return (
    <div className={`${panel} space-y-4 text-center`}>
      <h2 className="font-bold">{en ? "Choose a card to play face down" : "伏せる札を選んでください"}</h2>
      <div className="flex justify-center gap-4">
        {hand.map(n => (
          <button type="button" key={n} aria-pressed={value === n} onClick={() => setValue(n)}
            className={`rounded-xl p-2 ${selectableClass(value === n)}`}>
            <span className="mb-2 block text-xs">{n > 50 ? (en ? "High" : "大札") : (en ? "Low" : "小札")}</span>
            <span className="flex h-24 w-20 items-center justify-center rounded-lg bg-surface-base font-display text-3xl font-bold text-fg">{n}</span>
          </button>
        ))}
      </div>
      <label className="flex min-h-11 items-center justify-center gap-2 text-sm">
        <input type="checkbox" checked={lie} disabled={!canLie} onChange={e => setLie(e.target.checked)} className="size-5 accent-accent" />
        {canLie ? (en ? "Use my one bluff" : "ブラフを使う（決勝で1回）") : (en ? "Bluff already used" : "ブラフ使用済み")}
      </label>
      <p className="text-sm text-fg-muted">{en ? "Actual vote" : "実際の札"} <b>{value}</b> → {en ? "Claim" : "宣言"} <b className="text-accent">{claim}</b></p>
      <button type="button" className="btn-primary btn-lg w-full" onClick={() => send({ kind: "card", value, lie })}>
        {en ? `Play and claim ${claim}` : `「${claim}」と宣言する`}
      </button>
    </div>
  );
}

function RoundSummary({ result, label }: { result: Result; label: typeof nameOf }) {
  const en = useEnglish();
  return (
    <div className={`${panel} space-y-3`}>
      <div className="flex items-center justify-between text-sm">
        <strong>{en ? "Public cards" : "公開札"}　{result.cards.join(" · ")}</strong>
        <span className="text-fg-muted">{en ? "Average × 0.8" : "6票の平均 × 0.8"}</span>
      </div>
      <Scale votes={result.rows.map(p => p.vote)} target={result.target} average={result.average} />
      {result.rows.map(p => (
        <div key={p.id} className="flex flex-wrap items-center justify-between gap-1 rounded-lg bg-surface-overlay px-3 py-2 text-sm">
          <b>{label(p)}</b>
          <strong className="text-lg tabular-nums">{p.vote}</strong>
          <span className="text-xs text-fg-muted">{en ? "Off by" : "差"} {(p.gap / 15).toFixed(2)}</span>
          <span className={p.lost ? "text-accent" : p.closest ? "text-amber-200" : ""}>
            {result.final ? `${p.wins} ${en ? "W" : "勝"}` : `♥ ${p.life}　★ ${p.stars}`}
          </span>
          <p className="w-full text-xs text-fg-muted">
            {en ? "Total distance" : "的との差の合計"} {(p.distance / 15).toFixed(2)}
          </p>
          {p.card && <p className="w-full text-xs text-fg-muted">
            {p.card.high ? (en ? "High" : "大札") : (en ? "Low" : "小札")} → {p.card.value}
            {(p.card.value > 50) !== p.card.high && <b className="ml-2 text-accent">{en ? "Bluff!" : "ブラフ！"}</b>}
          </p>}
          {(p.lost || p.closest) && <p className="w-full text-xs font-semibold">
            {p.closest && <span className="text-amber-200">{result.final
              ? result.rows.every(s => s.closest) ? (en ? "Tie" : "引き分け") : (en ? "Round win" : "この回の勝者")
              : (en ? "Closest +1 ★" : "的に一番近い ★＋1")}</span>}
            {p.lost && <span className="text-accent"> −1 ♥ {p.life === 0 && (en ? "Out" : "脱落")}</span>}
          </p>}
        </div>
      ))}
    </div>
  );
}

function roundName(en: boolean, round: Pick<Match, "final" | "round">) {
  if (en) return `${round.final ? "Final" : "Qualifying"} · Round ${round.round}`;
  return `${round.final ? "決勝" : "予選"} 第${round.round}回`;
}

export function NumberReadGame() {
  const en = useEnglish();
  const { recordLocalPlay, setPlayMode } = usePlayPage();
  const online = useOnlineRoom("number-read");
  useEffect(() => {
    if (online.room?.code) setPlayMode({ mode: "online", roomCode: online.room.code });
    else if (online.joinCodeFromUrl) setPlayMode({ mode: "online" });
  }, [online.room?.code, online.joinCodeFromUrl, setPlayMode]);
  const [local, setGame] = useState<Match | null>(null);
  const [handoff, setHandoff] = useState(false);
  const reset = useCallback(() => setGame(null), []);
  usePlaySetupNavigation(online.phase !== "idle" || !local, reset);
  useScrollToTopOnChange(online.phase === "waiting");
  if (shouldShowOnlineRoomGate(online)) {
    const duel = online.room?.gameOptions.finalOnly;
    return <OnlineRoomGate online={online} onStart={() => online.handleStart()}
      extra={<p className="text-sm text-fg-muted">{duel ? (en ? "Final only" : "決勝だけ")
        : (en ? `Full match · CPU × ${5 - online.maxPlayers}` : `5人戦 · CPU ${5 - online.maxPlayers}人`)}</p>} />;
  }
  const remote = online.phase === "playing" || online.phase === "finished";
  const view = remote && online.gameState && "claims" in online.gameState ? online.gameState : null;
  if (remote && !view) return null;
  const game = view ?? local;
  const label: typeof nameOf = p => (!remote || p.cpu ? nameOf(p)
    : online.players.find(s => s.seatIndex === p.id)?.displayName || nameOf(p));

  function show(next: Match, previous?: number) {
    const seat = currentSeat(next);
    setHandoff(!!seat && seat.id !== previous && next.seats.filter(p => !p.cpu).length > 1);
    setGame(next);
    window.scrollTo(0, 0);
  }

  if (!game) return <Setup online={online} start={(count, duel) => {
    if (getGameBySlug("number-read")) recordLocalPlay();
    show(startMatch(count, duel));
  }} />;

  const mine = view?.seats.find(s => s.id === online.mySeat);
  const waiting = view && view.committedReady[online.mySeat] !== false;
  const seat = view ? mine : currentSeat(game);
  const { result, final, cards, seats } = game;
  const title = roundName(en, game);
  const winners = result?.winners;
  const history = game.history.length > 0 && (
    <details>
      <summary className="cursor-pointer py-3 text-center text-sm text-fg-muted">{en ? "Round history" : "これまでの結果"}（{game.history.length}）</summary>
      {game.history.slice().reverse().map(r => (
        <div key={roundName(en, r)} className="mb-4">
          <h3 className="mb-2 text-sm font-bold">{roundName(en, r)}</h3>
          <RoundSummary label={label} result={r} />
        </div>
      ))}
    </details>
  );
  if (result) return (
    <div className="mx-auto max-w-lg space-y-3">
      {winners && <ResultPanel variant="inline" winners={winners} draw={winners.length > 1}
        winnersLabel={result.rows.filter(p => winners.includes(p.id)).map(label).join(" / ")}
        sfxSeat={remote ? online.mySeat : undefined}
        {...getOnlineResultReplayProps(remote, online, () => online.handleRematch(), reset)} />}
      <h2 className="text-center font-display font-bold">{title} · {en ? "Reveal" : "答え合わせ"}</h2>
      <RoundSummary label={label} result={result} />
      {view && online.moveError && <p role="alert">{online.moveError}</p>}
      {!winners && waiting && <p className="text-center text-sm text-fg-muted">
        {en ? "Waiting for the remaining players" : "残っているプレイヤーの確認待ち"}
      </p>}
      {!winners && !waiting && <button type="button" className="btn-primary btn-lg w-full"
        disabled={remote && online.movePending} onClick={() => remote
          ? online.handleMove({ type: "number-read", action: { kind: "advance" } })?.catch(() => undefined) : show(advance(game))}>
        {result.rows.every(p => p.cpu || !p.life) ? (en ? "Finish CPU rounds" : "CPU対戦を最後まで進める")
          : !final && result.rows.filter(p => p.life).length === 2 ? (en ? "Start final" : "決勝へ進む")
          : (en ? "Next round" : "次のラウンドへ")}
      </button>}
      {history}
    </div>
  );
  if (view && (waiting || !seat)) {
    const pending = seats.filter(s => !s.cpu && !view.committedReady[s.id]);
    return <div className="mx-auto max-w-lg space-y-3">
      <TurnBanner playerIndex={online.mySeat} playerLabel={!seat ? (en ? "Eliminated · Watching" : "脱落 · 観戦中")
        : view.redraw !== undefined ? (en ? "Waiting for redraw" : "引き直し待ち")
        : (en ? "Locked in" : "確定済み")} stats={title} myTurn={false} showTurnPhrase={false} notice={online.moveError ?? undefined} />
      <div className={`${panel} space-y-3 text-center`}>
        <p>{en ? "Public cards" : "公開札"}　{cards.join(" · ")}</p>
        {seat?.card && <p>{en ? "Your card" : "あなたの伏せ札"}　{seat.card.value}</p>}
        {seat?.vote !== undefined && <p>{en ? "Your vote" : "あなたの数字"}　{seat.vote}</p>}
        {view.final && seats.map(s => view.claims[s.id] !== undefined && (
          <p key={s.id} className="text-sm">
            {label(s)} · {view.claims[s.id] ? (en ? "High" : "大札") : (en ? "Low" : "小札")}
          </p>
        ))}
        <p className="break-words text-sm text-fg-muted">{en ? "Waiting for " : "入力待ち　"}{pending.map(label).join(" · ")}</p>
      </div>
      {history}
    </div>;
  }
  if (!seat) return null;
  if (!remote && handoff) return (
    <div className={`${panel} mx-auto max-w-md space-y-5 py-12 text-center`}>
      <div className="text-sm text-fg-muted">{title}</div>
      <div className="font-display text-4xl font-bold text-accent">{label(seat)}</div>
      <p>{en ? "Pass the device. Keep your screen private." : "他の人に画面が見えないように、次の人に端末を渡してください。"}</p>
      <button className="btn-primary btn-lg" onClick={() => setHandoff(false)}>
        {en ? "I’m ready" : "受け取った"}
      </button>
    </div>
  );
  const other = seats.find(p => p.id !== seat.id)!;
  const otherClaim = view ? view.claims[other.id] : other.card?.high;
  const voting = !final || !!seat.card;
  function send(move: Move) {
    if (remote) {
      void online.handleMove({ type: "number-read", action: move })?.catch(() => undefined);
      return;
    }
    if (game && seat) show(commit(game, seat.id, move), seat.id);
  }
  return (
    <div key={title + seat.id + (online.room?.roundId ?? "")} className="mx-auto max-w-lg space-y-3">
      <TurnBanner playerIndex={seat.id} playerLabel={label(seat)} stats={title} notice={view ? online.moveError ?? undefined : undefined}
        action={game.redraw !== undefined ? (en ? "Redraw" : "引き直し")
          : voting ? (en ? "Vote" : "数字を選ぶ") : (en ? "Claim" : "札を選ぶ")} />
      <div className={`${panel} text-center`}>
        <div className="flex flex-wrap justify-center gap-2 text-xs">
          {seats.map(s => (
            <span key={s.id} className="rounded-lg bg-surface-overlay px-2 py-1.5">
              <b>{label(s)}</b>{" "}
              {final ? <>{s.wins}{en ? "W" : "勝"} · {en ? "Bluff" : "ブラフ"} {Number(s.bluff)}</>
                : <><span className="text-accent">♥{s.life}</span> <span className="text-amber-200">★{s.stars}</span></>}
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-center gap-3">
          <div className="text-xs text-fg-muted">{en ? "Public cards" : "公開札"}<br />{en ? "Avg × 0.8" : "平均 × 0.8"}</div>
          {cards.map((n, i) => <NumberCard key={i} value={n} />)}
        </div>
      </div>
      <fieldset disabled={remote && online.movePending} className="min-w-0">
        {game.redraw !== undefined ? (
          <div className={`${panel} space-y-3 text-center`}>
            <p>{en ? "More stars! Redraw one card or keep both." : "星の多いあなたは、公開札を1枚だけ引き直せます。"}</p>
            <div className="grid grid-cols-2 gap-2">
              {cards.map((n, i) => <button key={i} className="btn-secondary min-h-11" onClick={() => send({ kind: "redraw", index: i })}>
                {en ? `Redraw ${n}` : `${n}を引き直す`}
              </button>)}
            </div>
            <button className="btn-primary btn-md w-full" onClick={() => send({ kind: "redraw", index: -1 })}>{en ? "Keep both" : "このまま進む"}</button>
          </div>
        ) : seat.hand ? (
          <ChooseCard hand={seat.hand} canLie={seat.bluff} send={send} />
        ) : final && !seat.card ? (
          // 決勝で手札も伏せ札も無いのは同期の途中だけ。6票がそろわないので予想は出さない。
          <p className={`${panel} text-center text-sm text-fg-muted`}>{en ? "Syncing…" : "同期中…"}</p>
        ) : (
          <VotePanel cards={cards}
            others={seats.filter(s => s.id !== seat.id).map(s => ({ label: label(s), last: s.last }))}
            duel={seat.card && otherClaim !== undefined ? {
              own: seat.card.value, ownClaim: seat.card.high, high: otherClaim, canLie: other.bluff,
            } : undefined}
            submit={value => send({ kind: "vote", value })} />
        )}
      </fieldset>
      {history}
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { useEnglish } from "@/hooks/useEnglish";
import { selectableClass } from "@/lib/chip-styles";
import { calculate, HIGH, LOW } from "@/lib/play/number-read";

const fmt = (n: number) => n.toFixed(2);

export function Scale({ votes, target, average, yours }: {
  votes: number[]; target: number; average: number; yours?: number;
}) {
  const en = useEnglish();
  return (
    <div className="px-2 text-xs text-fg-muted">
      <div className="relative mb-1 mt-3 h-10" aria-hidden>
        <div className="absolute inset-x-0 top-5 h-1 rounded-full bg-surface-border" />
        {Array.from({ length: 11 }, (_, i) => (
          <span key={i} style={{ left: i * 10 + "%" }} className="absolute top-5 h-2 w-px bg-fg-subtle" />
        ))}
        <span style={{ left: average + "%" }} className="absolute top-2 h-6 border-l border-dashed border-sky-300" />
        {votes.map((v, i) => (
          <span key={i} style={{ left: v + "%", bottom: 13 + votes.slice(0, i).filter(x => x === v).length * 5 }}
            className={`absolute size-2.5 -translate-x-1/2 rounded-full ring-1 ring-surface-base ${i === yours ? "bg-accent" : "bg-fg"}`} />
        ))}
        <span style={{ left: target + "%" }} className="absolute -top-1 -translate-x-1/2 text-base text-amber-300">▼</span>
        <span className="absolute left-0 top-7">0</span><span className="absolute right-0 top-7">100</span>
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
        {yours !== undefined && <span className="text-accent">● {en ? "You" : "自分"}</span>}
        <span>● {en ? "Picks" : "投票"}</span>
        <span className="text-sky-300">┊ {en ? "Average" : "平均"} {fmt(average)}</span>
        <span className="text-amber-300">▼ {en ? "Target" : "的"} {fmt(target)}</span>
      </div>
    </div>
  );
}

function Stepper({ label, value, change, big = false }: {
  label: string; value: string; change: (v: string) => void; big?: boolean;
}) {
  const en = useEnglish();
  function arrow(delta: number) {
    return (
      <button type="button" disabled={delta < 0 ? +value <= 0 : +value >= 100}
        aria-label={label + (delta < 0 ? (en ? " decrease" : "を減らす") : (en ? " increase" : "を増やす"))}
        onClick={() => change(String(+value + delta))}
        className="btn-secondary min-h-11 min-w-11 disabled:opacity-40">
        {delta < 0 ? "▼" : "▲"}
      </button>
    );
  }
  return (
    <div className="flex items-center justify-center gap-1.5">
      {arrow(-1)}
      <input aria-label={label} inputMode="numeric" autoComplete="off" type="text" value={value}
        onFocus={e => e.target.select()}
        onChange={e => {
          const next = e.target.value;
          if (/^\d{0,3}$/.test(next) && +next <= 100) change(next);
        }}
        onBlur={() => change(String(+value))}
        className={`min-h-11 rounded-lg bg-surface-base text-center font-display font-bold tabular-nums ${big ? "w-28 text-4xl text-accent" : "w-14 text-lg"}`} />
      {arrow(1)}
    </div>
  );
}

// 予想に渡す情報は過去の投票、公開情報と自分の札のみ。進行中の対戦データは渡さない。
type Props = {
  others: { label: string; last?: number }[];
  cards: number[];
  duel?: { own: number; ownClaim: boolean; high: boolean; canLie: boolean };
  submit: (vote: number) => void;
};

export function VotePanel({ others, cards, duel, submit }: Props) {
  const en = useEnglish();
  const [vote, setVote] = useState("50");
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const [guesses, setGuesses] = useState(() => others.map(p => String(p.last ?? 50)));
  const [hidden, setHidden] = useState(duel?.high ? 80 : 20);
  const label = en ? "Your pick" : "あなたの数字";
  const votes = [+vote, ...guesses.map(Number)];
  const actual = calculate(votes, duel ? [...cards, duel.own, hidden] : cards);
  const rank = 1 + actual.gaps.filter(gap => gap < actual.gaps[0]).length;
  const ties = actual.gaps.slice(1).includes(actual.gaps[0]);
  const truth = en ? "Honest" : "正直";
  const lie = en ? "Bluff" : "ブラフ";
  return (
    <div className="scroll-mt-16 space-y-3" ref={panel}>
      <div className="rounded-2xl border border-surface-border bg-surface-raised p-4 text-center">
        {duel && (
          <p className="mb-3 text-sm">
            {en ? "You" : "自分"} <b className="text-amber-300">{duel.own}</b> → {duel.ownClaim ? (en ? "High" : "大札") : (en ? "Low" : "小札")}
            <span className="mx-2 text-fg-subtle">/</span>
            {en ? "Rival claims" : "相手の宣言"} <b>{duel.high ? (en ? "High" : "大札") : (en ? "Low" : "小札")}</b>
          </p>
        )}
        <p className="mb-2 text-sm text-fg-muted">{label}</p>
        <Stepper label={label} value={vote} change={setVote} big />
        <div className="flex items-center gap-3 text-xs text-fg-muted">
          0<input aria-label={en ? "Adjust your pick" : "数字の調整"} type="range" min={0} max={100}
            value={+vote} onChange={e => setVote(e.target.value)} className="h-11 w-full min-w-0 accent-accent" />100
        </div>
        <button type="button" aria-expanded={open} onClick={() => {
          setOpen(!open);
          if (!open) requestAnimationFrame(() => {
            if (panel.current && panel.current.getBoundingClientRect().bottom > window.innerHeight) {
              panel.current.scrollIntoView({ block: "start" });
            }
          });
        }}
          className="btn-secondary min-h-11 w-full text-sm">
          {en ? "Prediction simulator" : "予想シミュレーター"} {open ? "−" : "＋"}
        </button>
        {open && (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-fg-muted">
              {en ? "Public" : "公開札"} <b className="text-amber-200">{cards.join(" · ")}</b>
              {"　"}{en ? "Private guesses" : "相手の数字を予想（非公開）"}
            </p>
            {others.map(({ label: name, last }, i) => (
              <div key={name} className="flex items-center justify-between gap-1">
                <div className="text-left text-sm font-bold">{name}
                  {last !== undefined && <div className="text-xs font-normal text-fg-muted">{en ? "Last" : "前回"} {last}</div>}
                </div>
                <Stepper label={name + (en ? " prediction" : "の予想")} value={guesses[i]}
                  change={v => setGuesses(guesses.map((old, j) => i === j ? v : old))} />
              </div>
            ))}
            {duel && (
              <div>
                <p className="mb-2 text-sm">{en ? "Predict their card" : "相手の伏せ札を予想"}</p>
                <div className="grid gap-3 min-[375px]:grid-cols-2">
                  {[duel.high, !duel.high].map((high, i) => {
                    const values = high ? HIGH : LOW;
                    const locked = i === 1 && !duel.canLie;
                    return (
                      <div key={i} className="space-y-1 text-xs">
                        <p>{i ? lie : truth}</p>
                        {locked ? <p className="text-fg-muted">{en ? "Already used" : "使用済み"}</p> : (
                          <div className="grid grid-cols-3 gap-1">
                            {values.map(v => {
                              const [mine, theirs] = calculate(votes, [...cards, duel.own, v]).gaps;
                              return (
                                <button key={v} type="button" aria-pressed={v === hidden} onClick={() => setHidden(v)}
                                  className={`min-h-14 min-w-11 rounded-lg font-bold ${selectableClass(v === hidden)}`}>
                                  {v}<br />{mine === theirs ? (en ? "Tie" : "分") : mine < theirs ? (en ? "Win" : "勝") : (en ? "Loss" : "負")}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {+vote === +guesses[0] && <p className="mt-2 text-xs text-fg-muted">
                  {en ? "Identical picks always tie." : "投票が同じ数字なら、どの札でも引き分けです。"}
                </p>}
              </div>
            )}
            <div className="rounded-xl bg-surface-base px-2 py-3">
              <div className="flex flex-wrap justify-center gap-2 text-sm font-semibold" aria-live="polite">
                <span className="text-accent">{en ? "Projected rank" : "予想順位"} {ties ? (en ? "T" : "同率") : ""}{rank}{en ? "" : "位"}</span>
                <span>{en ? "Distance" : "的との差"} {fmt(actual.gaps[0] / 15)}</span>
              </div>
              <Scale {...actual} votes={votes} yours={0} />
            </div>
          </div>
        )}
      </div>
      <button type="button" disabled={!vote} className="btn-primary btn-lg w-full" onClick={() => submit(+vote)}>
        {en ? `Lock in ${vote}` : `${vote} で投票する`}
      </button>
    </div>
  );
}

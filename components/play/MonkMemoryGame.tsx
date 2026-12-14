"use client";

import { englishLabel, englishRoomError } from "@/lib/i18n/play";
import { useEnglish } from "@/hooks/useEnglish";
import { useCallback, useEffect, useState } from "react";
import { useOnlineFirstPlayer } from "@/hooks/useOnlineFirstPlayer";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";
import { playSeatLabel, playWinnersLabel } from "@/lib/local-seat-label";
import { getOnlineResultReplayProps } from "@/lib/online/result-replay";
import { cpuThinkDelayMs } from "@/lib/play/cpu/difficulty";
import type { CpuDifficulty } from "@/lib/play/cpu/types";
import { chooseMove, createCpuMemory, rememberTurn } from "@/lib/play/monk-memory/ai";
import { getPlayerTurnStyle } from "@/lib/player-colors";
import {
  advance, canCall, finished, reveal, role, startMemory, type MemoryGame,
} from "@/lib/play/monk-memory";
import { usePlayPage } from "./PlayPageContext";
import { MonkCard, Portrait } from "./MonkCard";
import { usePlaySetupNavigation } from "./usePlaySetupNavigation";
import { ResultPanel } from "./shared/ResultPanel";
import { LocalCpuSetupExtra } from "./shared/LocalCpuSetupExtra";
import { resolveHumanSeatPreference, type HumanSeatPreference } from "./shared/LocalCpuHumanSeatPicker";
import { OnlineRoomGate, shouldShowOnlineRoomGate } from "./shared/OnlineRoomGate";
import { OnlineFirstPlayerPicker } from "./shared/OnlineFirstPlayerPicker";
import { OnlineSetupPanel } from "./shared/OnlineSetupPanel";
import type { LocalMatchSetupKind } from "./shared/PlayModeLocalMatchTabs";
import { TurnBanner } from "./shared/TurnBanner";

export function MonkMemoryGame() {
  const en = useEnglish();
  const { recordLocalPlay, playMode, setPlayMode } = usePlayPage();
  const online = useOnlineRoom("monk-memory");
  const { firstPlayer, onFirstPlayerChange } = useOnlineFirstPlayer(online);
  const [local, setLocal] = useState<MemoryGame | null>(null);
  const [difficulty, setDifficulty] = useState<CpuDifficulty>("normal");
  const [seatPreference, setSeatPreference] = useState<HumanSeatPreference>(0);
  const [callRound, setCallRound] = useState<string | null>(null);
  const round = online.room?.roundId ?? "local";
  const calling = callRound === round;
  const [cpuMemory, setCpuMemory] = useState(createCpuMemory);
  const cpu = playMode.mode === "cpu";
  const cpuTurn = cpu && local && local.player !== playMode.humanSeat;
  const reset = useCallback(() => {
    setLocal(null);
    setCallRound(null);
    setPlayMode({ mode: "local" });
  }, [setPlayMode]);
  usePlaySetupNavigation(!local, reset);

  useEffect(() => {
    if (online.room?.code) setPlayMode({ mode: "online", roomCode: online.room.code });
    else if (online.joinCodeFromUrl) setPlayMode({ mode: "online" });
  }, [online.room?.code, online.joinCodeFromUrl, setPlayMode]);

  function start(kind: LocalMatchSetupKind) {
    recordLocalPlay();
    setPlayMode(kind === "cpu"
      ? { mode: "cpu", humanSeat: resolveHumanSeatPreference(seatPreference) }
      : { mode: "local" });
    setCpuMemory(createCpuMemory());
    setCallRound(null);
    setLocal(startMemory());
  }

  useEffect(() => {
    if (!local || !cpuTurn || local.outcome || finished(local)) return;
    let timer = window.setTimeout(() => {
      const move = chooseMove(local, cpuMemory, difficulty);
      if (!move) return;
      const flip = () => {
        setCallRound(null);
        setLocal(reveal({ ...local, calling: move.calling }, move.index));
      };
      if (move.calling) {
        setCallRound("local");
        timer = window.setTimeout(flip, 900);
      } else {
        flip();
      }
    }, cpuThinkDelayMs(difficulty));
    return () => window.clearTimeout(timer);
  }, [local, cpuTurn, difficulty, cpuMemory]);

  const openingPicker = (
    <OnlineFirstPlayerPicker
      players={online.players}
      value={firstPlayer}
      onChange={online.isHost ? onFirstPlayerChange : undefined}
      readOnly={!online.isHost}
    />
  );
  if (shouldShowOnlineRoomGate(online)) {
    return <OnlineRoomGate online={online} onStart={() => online.handleStart({ firstPlayer })} extra={openingPicker} />;
  }
  const inRoom = online.phase === "playing" || online.phase === "finished";
  if (!local && !inRoom) {
    return (
      <OnlineSetupPanel
        title={en ? "Call the Monk" : "坊主宣言"}
        description={en ? "Match two crests. Think you know where a monk is? Call it before you flip!" : "同じ紋の札をそろえよう。坊主の場所が読めたら、めくる前に坊主宣言！"}
        mode={playMode.mode}
        onModeChange={mode => setPlayMode({ mode })}
        onlineSupported
        onCreateRoom={online.handleCreate}
        onJoinRoom={online.handleJoin}
        initialJoinCode={online.joinCodeFromUrl}
        loading={online.loading}
        error={online.error}
        onStartLocal={start}
        extra={kind => <>
          <div className="flex justify-center gap-4">
            {(["殿", "姫", "坊主"] as const).map(kind => (
              <div key={kind} className="text-center text-xs">
                <div className="mx-auto mb-1 size-16"><Portrait kind={kind} /></div>
                <strong>{en ? englishLabel(kind) : kind}</strong>
                <p className="text-fg-muted">{kind === "殿" ? (en ? "2 points" : "2点") : kind === "姫" ? (en ? "3 + pot" : "3点＋回収") : (en ? "Lose half" : "半分失う")}</p>
              </div>
            ))}
          </div>
          <LocalCpuSetupExtra
            kind={kind}
            difficulty={difficulty}
            onDifficultyChange={setDifficulty}
            humanSeat={seatPreference}
            onHumanSeatChange={setSeatPreference}
          />
        </>}
      />
    );
  }

  const remote = inRoom && online.gameState && "canCall" in online.gameState ? online.gameState : null;
  const game = remote ?? local;
  if (!game) return null;
  const { player, scores, outcome, open } = game;
  const over = "phase" in game ? game.phase === "game-over" : finished(game);
  const available = "canCall" in game ? game.canCall : canCall(game);
  const draw = scores[0] === scores[1];
  const winners = draw ? [0, 1] : [scores[0] > scores[1] ? 0 : 1];
  const next = local && outcome ? advance(local) : null;
  const waiting = remote?.committedReady[online.mySeat];
  const myTurn = remote ? player === online.mySeat : !cpuTurn;
  const canFlip = myTurn && !over && !outcome && !online.movePending;
  const name = (seat: number) => {
    if (cpu) return seat === playMode.humanSeat ? (en ? "You" : "あなた") : "CPU";
    const label = playSeatLabel(inRoom, online.players, seat);
    return en && !inRoom ? englishLabel(label) : label;
  };
  const action = !myTurn
    ? cpuTurn
      ? calling ? (en ? "CPU calls a monk!" : "CPUが坊主宣言！") : (en ? "Thinking…" : "考え中…")
      : (en ? "Waiting for opponent" : "相手の選択待ち")
    : calling
    ? (en ? "Pick the monk" : "坊主だと思う札を選ぶ")
    : open.length
      ? (en ? "Find the matching crest" : "同じ紋をもう1枚")
      : available ? (en ? "Flip a card or call a monk" : "1枚めくるか、坊主宣言") : (en ? "Flip a card" : "1枚めくる");

  function flip(index: number) {
    if (!canFlip) return;
    if (remote) {
      void online.handleMove({ type: "monk-reveal", index, call: calling })?.catch(() => undefined);
    } else if (local) {
      setLocal(reveal({ ...local, calling }, index));
    }
    setCallRound(null);
  }

  function confirm() {
    if (remote) {
      void online.handleMove({ type: "monk-advance" })?.catch(() => undefined);
    } else if (local && next) {
      if (cpu) setCpuMemory(rememberTurn(cpuMemory, local));
      setLocal(next);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-3">
      {over ? (
        <ResultPanel
          variant="inline"
          winners={winners}
          winnersLabel={inRoom ? playWinnersLabel(true, online.players, winners) : undefined}
          draw={draw}
          sfxSeat={inRoom ? online.mySeat : undefined}
          replayExtra={inRoom && online.isHost ? openingPicker : undefined}
          {...getOnlineResultReplayProps(inRoom, online, () => online.handleRematch({ firstPlayer }), () => start(cpu ? "cpu" : "pvp"))}
        />
      ) : (
        <TurnBanner
          playerIndex={player}
          playerLabel={name(player)}
          myTurn={inRoom && myTurn && !outcome}
          action={outcome ? undefined : action}
          notice={online.moveError
            ? (en ? englishRoomError(online.moveError) : online.moveError)
            : (en ? outcome?.messageEn : outcome?.message)}
        />
      )}

      <div className="flex items-center gap-2 text-center text-xs tabular-nums">
        {scores.map((score, i) => {
          const style = getPlayerTurnStyle(i);
          return (
            <div key={i} className={`min-w-0 flex-1 rounded-lg border px-1 py-1 ${style.sectionBorder} ${style.sectionBg} ${i === 1 ? "order-last" : ""}`}>
              <strong className={`flex justify-center gap-1 ${style.label}`}>
                <span className="truncate">{name(i)}</span>
                {inRoom && i === online.mySeat && <span className="shrink-0">{en ? "(You)" : "（自分）"}</span>}
                <span className="shrink-0">{score}{en ? " pts" : "点"}</span>
              </strong>
              <p className="text-fg-muted">{en ? `Calls left: ${game.calls[i]}` : `宣言 残り${game.calls[i]}回`}</p>
            </div>
          );
        })}
        <div className="text-fg-muted">{en ? "Pot" : "捨て場"}<p className="font-bold text-fg">{game.pot}{en ? " pts" : "点"}</p></div>
      </div>

      <div data-board className="grid grid-cols-5 gap-1.5 rounded-2xl border border-surface-border bg-surface-base p-2">
        {game.cards.map((value, i) => {
          if (!value) return <div key={i} className="aspect-[4/5] rounded-lg border border-dashed border-surface-border" />;
          const card = value !== "hidden" && (open.includes(i) || over) ? value : null;
          const kind = card && role(card);
          return (
            <button
              key={i}
              type="button"
              aria-label={en ? `Card ${i + 1}, ${card && kind ? (card === "坊主" ? "Monk" : `${englishLabel(kind)}, ${englishLabel(card)}`) : "face down"}` : `${i + 1}番・${card ? (card === "坊主" ? card : kind + "・" + card) : "伏せ札"}`}
              disabled={!!card || !canFlip}
              onClick={() => flip(i)}
              className={`relative grid aspect-[4/5] min-h-11 min-w-11 place-items-center rounded-lg border bg-surface-raised focus-visible:ring-2 focus-visible:ring-accent enabled:hover:border-accent ${card || calling ? "border-accent" : "border-surface-border"}`}
            >
              <MonkCard card={card} number={i + 1} />
            </button>
          );
        })}
      </div>

      {!over && (
        <div className="flex min-h-11 justify-center">
          {outcome ? (
            <button type="button" className="btn-primary btn-md min-h-11 disabled:opacity-50"
              disabled={online.movePending || waiting} onClick={confirm}>
              {waiting ? (en ? "Waiting for opponent" : "相手の確認待ち")
                : remote ? (en ? "Confirm cards" : "札を確認した")
                : next && finished(next) ? (en ? "See results" : "結果を見る")
                : cpu ? (en ? "Continue" : "次へ")
                : outcome.again ? (en ? "Go again" : "もう一手") : (en ? "Pass turn" : "交代する")}
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary btn-md min-h-11 disabled:opacity-50"
              disabled={!available || !canFlip}
              aria-pressed={calling}
              onClick={() => setCallRound(calling ? null : round)}
            >
              {calling && myTurn ? (en ? "Cancel call" : "宣言を取り消す") : (en ? "Call the Monk" : "坊主宣言")}
            </button>
          )}
        </div>
      )}
      <div className="space-y-1 text-center text-xs leading-relaxed text-fg-muted">
        <p>{en ? "Lord +2. Princess +3 and up to 3 from the pot." : "殿は2点。姫は3点と捨て場から最大3点。"}</p>
        <p>{en ? "Monk: lose half your points, rounded up." : "坊主は得点の半分（切り上げ）を捨て場へ。"}</p>
        <p>{en ? "Call: +3 if right. If wrong, your opponent gets 2." : "宣言は当たれば3点、外すと相手に2点。"}</p>
      </div>
    </div>
  );
}

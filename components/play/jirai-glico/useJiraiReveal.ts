"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playSfx } from "@/hooks/useSfx";
import { GOAL_STEP, type JiraiGlicoState, type PlayerId } from "@/lib/play/jirai-glico";

export function useJiraiReveal() {
  const [explodeStep, setExplodeStep] = useState<number | null>(null);
  const [animation, setAnimation] = useState<{
    positions: JiraiGlicoState["positions"];
    revealed: JiraiGlicoState["revealed"];
    faceUp: boolean;
    jumping: PlayerId | null;
    falling: boolean;
  } | null>(null);
  const revealTimer = useRef<number | null>(null);

  const clearRevealTimer = useCallback(() => {
    if (revealTimer.current !== null) {
      window.clearTimeout(revealTimer.current);
      revealTimer.current = null;
    }
  }, []);

  useEffect(() => () => clearRevealTimer(), [clearRevealTimer]);

  const animateReveal = useCallback(
    (
      snapshot: Pick<JiraiGlicoState, "positions" | "revealed">,
      next: Pick<JiraiGlicoState, "revealed" | "lastEvent">,
      onComplete: () => void,
    ) => {
      const afterReveal = () => {
        setExplodeStep(null);
        setAnimation(null);
        onComplete();
      };
      setExplodeStep(null);
      const event = next.lastEvent;
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      clearRevealTimer();
      const later = (callback: () => void, delay: number) => {
        revealTimer.current = window.setTimeout(callback, delay);
      };

      if (reduced) {
        playSfx("reveal");
        setAnimation(null);
        if (event?.hitOpponentMine) playSfx("explosion");
        later(afterReveal, 700);
        return;
      }

      const frame = {
        positions: snapshot.positions,
        revealed: snapshot.revealed,
        faceUp: false,
        jumping: null,
        falling: false,
      };
      setAnimation(frame);
      later(() => {
        playSfx("reveal");
        const faceUp = { ...frame, faceUp: true };
        setAnimation(faceUp);
        if (event?.winner == null || event.landedStep == null || event.finalStep == null) {
          later(afterReveal, 650);
          return;
        }

        const { winner, hitOpponentMine } = event;
        const landing = Math.min(GOAL_STEP, event.landedStep);
        const destination = Math.min(GOAL_STEP, event.finalStep);
        const move = (step: number, falling: boolean) => {
          const positions: JiraiGlicoState["positions"] = [...snapshot.positions];
          positions[winner] = step;
          setAnimation({
            ...faceUp,
            positions,
            revealed: step === landing || falling ? next.revealed : snapshot.revealed,
            jumping: winner,
            falling,
          });
          if (falling) {
            if (step > destination) later(() => move(step - 1, true), 62);
            else later(afterReveal, 370);
          } else if (step < landing) {
            later(() => move(step + 1, false), 112);
          } else if (hitOpponentMine) {
            playSfx("explosion");
            setExplodeStep(landing);
            later(() => move(landing - 1, true), 240);
          } else {
            later(afterReveal, 490);
          }
        };
        later(() => move(snapshot.positions[winner] + 1, false), 250);
      }, 230);
    },
    [clearRevealTimer]
  );
  return { animation, explodeStep, animateReveal, clearRevealTimer, setAnimation, setExplodeStep };
}

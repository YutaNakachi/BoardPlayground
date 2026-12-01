import type { SfxId } from "./catalog";
import { getSfxEnabled } from "./prefs";
import { SFX_RECIPES } from "./synth";

/**
 * 効果音の再生（ブラウザ専用）。
 * - AudioContext は最初のユーザー操作（pointerdown / keydown）で作る・再開する（自動再生ポリシー対策）
 * - 効果音 OFF、タブ非表示、操作前は鳴らさない
 * - 同じ音を同じ瞬間に何度も重ねない（短い間隔の重複は間引く）
 */

const MASTER_VOLUME = 0.55;
/** 同じ音の重複とみなす間隔（秒） */
const DEDUPE_SEC = 0.025;

type AudioContextCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;
let unlockInstalled = false;
const lastPlayed = new Map<string, number>();

declare global {
  interface Window {
    webkitAudioContext?: AudioContextCtor;
    /** 開発時の確認用: true にすると再生した効果音をコンソールに出す */
    __BP_SFX_DEBUG__?: boolean;
    /** 開発時の確認用: 再生要求の記録 */
    __BP_SFX_LOG__?: string[];
  }
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(comp).connect(ctx.destination);
  } catch {
    ctx = null;
    master = null;
  }
  return ctx;
}

/** ユーザー操作の中で呼ぶ: AudioContext を用意・再開する */
export function primeSfx(): void {
  unlock();
}

function unlock() {
  unlocked = true;
  if (!getSfxEnabled()) return;
  const c = ensureContext();
  if (c && c.state === "suspended") void c.resume().catch(() => {});
}

/** 最初のユーザー操作で AudioContext を用意するリスナーを登録する（何度呼んでも 1 回だけ） */
export function installSfxUnlock(): void {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const opts = { capture: true, passive: true } as const;
  window.addEventListener("pointerdown", unlock, opts);
  window.addEventListener("keydown", unlock, opts);
  window.addEventListener("touchend", unlock, opts);
}

export type PlaySfxOptions = {
  /** 再生開始までの遅れ（ms）。演出のタイミングに合わせる */
  delayMs?: number;
  /** 音量の倍率（0〜1.5 程度） */
  volume?: number;
};

export function playSfx(id: SfxId, options: PlaySfxOptions = {}): void {
  if (typeof window === "undefined") return;
  if (window.__BP_SFX_DEBUG__) {
    (window.__BP_SFX_LOG__ ??= []).push(id);
    console.debug("[sfx]", id, options.delayMs ? `+${options.delayMs}ms` : "");
  }
  if (!getSfxEnabled()) return;
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  if (!unlocked) return;
  const c = ensureContext();
  if (!c || !master) return;
  if (c.state === "suspended") void c.resume().catch(() => {});

  const t = c.currentTime + 0.005 + Math.max(0, options.delayMs ?? 0) / 1000;
  const key = `${id}@${Math.round(t / DEDUPE_SEC)}`;
  if (lastPlayed.has(key)) return;
  lastPlayed.set(key, t);
  if (lastPlayed.size > 64) {
    for (const [k, v] of lastPlayed) if (v < c.currentTime - 1) lastPlayed.delete(k);
  }

  try {
    let out: AudioNode = master;
    const volume = options.volume ?? 1;
    if (volume !== 1) {
      const g = c.createGain();
      g.gain.value = Math.max(0, Math.min(1.5, volume));
      g.connect(master);
      out = g;
    }
    SFX_RECIPES[id](c, out, t);
  } catch {
    // 効果音の失敗でゲームを止めない
  }
}

/** 効果音を OFF にしたとき、鳴っている音を止める */
export function suspendSfx(): void {
  if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
}

import type { SfxId } from "./catalog";

/**
 * 効果音の合成（Web Audio API のオシレーター・フィルター付きノイズ・エンベロープだけで作る）。
 * どれも短く（ほぼ 1 秒未満）、耳に痛い高音・大音量を避ける。
 */

type Ctx = BaseAudioContext;

const noiseBuffers = new WeakMap<Ctx, AudioBuffer>();

function noiseBuffer(ctx: Ctx): AudioBuffer {
  let buf = noiseBuffers.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buf);
  }
  return buf;
}

/** 0 → peak（attack）→ ほぼ 0（decay）の減衰エンベロープ */
function envelope(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

type ToneOpts = {
  type?: OscillatorType;
  freq: number;
  freqEnd?: number;
  at?: number;
  attack?: number;
  decay: number;
  gain: number;
};

function tone(ctx: Ctx, out: AudioNode, t0: number, o: ToneOpts) {
  const t = t0 + (o.at ?? 0);
  const attack = o.attack ?? 0.004;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.freqEnd), t + attack + o.decay);
  }
  envelope(g, t, o.gain, attack, o.decay);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + attack + o.decay + 0.02);
}

type NoiseOpts = {
  filter?: BiquadFilterType;
  freq: number;
  freqEnd?: number;
  q?: number;
  at?: number;
  attack?: number;
  decay: number;
  gain: number;
};

function noise(ctx: Ctx, out: AudioNode, t0: number, o: NoiseOpts) {
  const t = t0 + (o.at ?? 0);
  const attack = o.attack ?? 0.002;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = ctx.createBiquadFilter();
  f.type = o.filter ?? "bandpass";
  f.frequency.setValueAtTime(o.freq, t);
  if (o.freqEnd !== undefined) {
    f.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + attack + o.decay);
  }
  f.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  envelope(g, t, o.gain, attack, o.decay);
  src.connect(f).connect(g).connect(out);
  // バッファ内の開始位置をずらして毎回少し違う質感にする
  src.start(t, Math.random() * 0.5);
  src.stop(t + attack + o.decay + 0.02);
}

/** 少しだけ音程を揺らす（同じ音の連打が機械的にならないように） */
function vary(base: number, amount = 0.04): number {
  return base * (1 + (Math.random() * 2 - 1) * amount);
}

/** 音符（半音番号 → 周波数。69 = A4 = 440Hz） */
function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}

function notes(
  ctx: Ctx,
  out: AudioNode,
  t: number,
  seq: readonly (readonly [note: number, at: number, decay: number])[],
  type: OscillatorType,
  gain: number
) {
  for (const [n, at, decay] of seq) {
    tone(ctx, out, t, { type, freq: midi(n), at, attack: 0.01, decay, gain });
    // 1 オクターブ上を薄く重ねてベル感を出す
    tone(ctx, out, t, { type: "sine", freq: midi(n + 12), at, attack: 0.01, decay: decay * 0.6, gain: gain * 0.25 });
  }
}

type Recipe = (ctx: Ctx, out: AudioNode, t: number) => void;

export const SFX_RECIPES: Record<SfxId, Recipe> = {
  tap: (ctx, out, t) => {
    tone(ctx, out, t, { freq: vary(900), freqEnd: 700, decay: 0.05, gain: 0.16 });
  },
  select: (ctx, out, t) => {
    tone(ctx, out, t, { type: "triangle", freq: vary(620), freqEnd: 940, decay: 0.07, gain: 0.16 });
  },
  "stone-place": (ctx, out, t) => {
    noise(ctx, out, t, { freq: vary(3200, 0.1), q: 2.5, decay: 0.03, gain: 0.5 });
    tone(ctx, out, t, { freq: vary(2350), decay: 0.09, gain: 0.12 });
    tone(ctx, out, t, { freq: vary(1180), decay: 0.06, gain: 0.1 });
  },
  "wood-place": (ctx, out, t) => {
    noise(ctx, out, t, { freq: vary(1900, 0.1), q: 1.6, decay: 0.035, gain: 0.7 });
    tone(ctx, out, t, { type: "triangle", freq: vary(560), freqEnd: 420, decay: 0.06, gain: 0.22 });
    tone(ctx, out, t, { freq: 170, freqEnd: 110, decay: 0.07, gain: 0.25 });
  },
  flip: (ctx, out, t) => {
    noise(ctx, out, t, { filter: "highpass", freq: 2600, decay: 0.02, gain: 0.25 });
    tone(ctx, out, t, { type: "triangle", freq: vary(700, 0.08), freqEnd: 1250, decay: 0.06, gain: 0.12 });
  },
  slide: (ctx, out, t) => {
    noise(ctx, out, t, { freq: 700, freqEnd: 1500, q: 1.2, attack: 0.04, decay: 0.16, gain: 0.22 });
    tone(ctx, out, t, { type: "triangle", freq: vary(480), at: 0.17, decay: 0.05, gain: 0.12 });
  },
  capture: (ctx, out, t) => {
    noise(ctx, out, t, { freq: 1600, q: 1.4, decay: 0.04, gain: 0.6 });
    tone(ctx, out, t, { type: "triangle", freq: vary(520), freqEnd: 240, decay: 0.16, gain: 0.2 });
    tone(ctx, out, t, { freq: 150, freqEnd: 80, decay: 0.12, gain: 0.25 });
  },
  crumble: (ctx, out, t) => {
    for (let i = 0; i < 6; i++) {
      noise(ctx, out, t, {
        filter: "lowpass",
        freq: vary(1400 - i * 150, 0.2),
        at: i * 0.04 + Math.random() * 0.02,
        decay: 0.06,
        gain: 0.35 - i * 0.04,
      });
    }
    tone(ctx, out, t, { freq: 120, freqEnd: 60, decay: 0.25, gain: 0.2 });
  },
  shatter: (ctx, out, t) => {
    noise(ctx, out, t, { filter: "highpass", freq: 2500, decay: 0.32, gain: 0.25 });
    for (let i = 0; i < 5; i++) {
      tone(ctx, out, t, {
        freq: 2200 + Math.random() * 2200,
        at: i * 0.03 + Math.random() * 0.03,
        decay: 0.15,
        gain: 0.05,
      });
    }
  },
  "line-draw": (ctx, out, t) => {
    noise(ctx, out, t, { freq: 1200, freqEnd: 2600, q: 3, attack: 0.02, decay: 0.1, gain: 0.18 });
    tone(ctx, out, t, { freq: vary(520), freqEnd: 780, attack: 0.01, decay: 0.09, gain: 0.1 });
  },
  "box-complete": (ctx, out, t) => {
    notes(ctx, out, t, [[79, 0, 0.18], [86, 0.07, 0.3]], "triangle", 0.13);
  },
  "dice-roll": (ctx, out, t) => {
    for (let i = 0; i < 7; i++) {
      const at = i * 0.055 + Math.random() * 0.025;
      noise(ctx, out, t, { freq: vary(2400, 0.25), q: 3, at, decay: 0.025, gain: 0.35 });
      tone(ctx, out, t, { type: "triangle", freq: vary(900, 0.2), at, decay: 0.02, gain: 0.05 });
    }
  },
  "dice-land": (ctx, out, t) => {
    noise(ctx, out, t, { filter: "lowpass", freq: 900, decay: 0.07, gain: 0.5 });
    tone(ctx, out, t, { freq: 150, freqEnd: 90, decay: 0.1, gain: 0.3 });
    noise(ctx, out, t, { freq: 2200, q: 3, at: 0.08, decay: 0.025, gain: 0.2 });
  },
  "seed-drop": (ctx, out, t) => {
    tone(ctx, out, t, { freq: vary(1500, 0.1), freqEnd: 950, decay: 0.05, gain: 0.12 });
    noise(ctx, out, t, { freq: 2800, q: 2, decay: 0.02, gain: 0.25 });
  },
  "coin-drop": (ctx, out, t) => {
    const hits = [0, 0.12, 0.2];
    hits.forEach((at, i) => {
      const g = 0.11 * (1 - i * 0.3);
      tone(ctx, out, t, { freq: 2090, at, decay: 0.25, gain: g });
      tone(ctx, out, t, { freq: 2890, at, decay: 0.18, gain: g * 0.6 });
      tone(ctx, out, t, { freq: 3730, at, decay: 0.12, gain: g * 0.4 });
    });
  },
  splash: (ctx, out, t) => {
    noise(ctx, out, t, { freq: 1400, freqEnd: 380, q: 0.9, attack: 0.01, decay: 0.35, gain: 0.4 });
    tone(ctx, out, t, { freq: 320, freqEnd: 700, at: 0.04, decay: 0.08, gain: 0.12 });
    tone(ctx, out, t, { freq: 420, freqEnd: 900, at: 0.12, decay: 0.06, gain: 0.07 });
  },
  "card-pick": (ctx, out, t) => {
    noise(ctx, out, t, { filter: "highpass", freq: 3000, attack: 0.01, decay: 0.05, gain: 0.22 });
  },
  "card-flip": (ctx, out, t) => {
    noise(ctx, out, t, { freq: 2300, q: 1.2, attack: 0.005, decay: 0.06, gain: 0.32 });
    tone(ctx, out, t, { type: "triangle", freq: vary(820), at: 0.05, decay: 0.04, gain: 0.1 });
  },
  reveal: (ctx, out, t) => {
    notes(ctx, out, t, [[72, 0, 0.2], [79, 0.09, 0.35]], "triangle", 0.12);
  },
  zap: (ctx, out, t) => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2400;
    f.connect(out);
    tone(ctx, f, t, { type: "sawtooth", freq: 1600, freqEnd: 180, decay: 0.18, gain: 0.12 });
    tone(ctx, f, t, { type: "square", freq: 1210, freqEnd: 140, decay: 0.16, gain: 0.05 });
  },
  cannon: (ctx, out, t) => {
    noise(ctx, out, t, { filter: "lowpass", freq: 900, freqEnd: 180, decay: 0.38, gain: 0.7 });
    tone(ctx, out, t, { freq: 95, freqEnd: 40, decay: 0.3, gain: 0.4 });
  },
  explosion: (ctx, out, t) => {
    noise(ctx, out, t, { filter: "lowpass", freq: 1400, freqEnd: 90, attack: 0.008, decay: 0.7, gain: 0.75 });
    tone(ctx, out, t, { freq: 70, freqEnd: 32, decay: 0.55, gain: 0.45 });
    noise(ctx, out, t, { freq: 600, q: 0.8, at: 0.12, decay: 0.3, gain: 0.25 });
  },
  sparkle: (ctx, out, t) => {
    const seq = [84, 88, 91, 96, 100];
    seq.forEach((n, i) => {
      tone(ctx, out, t, { freq: midi(n), at: i * 0.06, attack: 0.005, decay: 0.22, gain: 0.07 });
    });
  },
  error: (ctx, out, t) => {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1100;
    f.connect(out);
    tone(ctx, f, t, { type: "square", freq: 196, decay: 0.08, gain: 0.1 });
    tone(ctx, f, t, { type: "square", freq: 185, at: 0.11, decay: 0.1, gain: 0.1 });
  },
  "turn-chime": (ctx, out, t) => {
    notes(ctx, out, t, [[81, 0, 0.25], [88, 0.11, 0.4]], "sine", 0.1);
  },
  win: (ctx, out, t) => {
    notes(
      ctx,
      out,
      t,
      [[72, 0, 0.18], [76, 0.11, 0.18], [79, 0.22, 0.18], [84, 0.33, 0.7], [76, 0.33, 0.6], [79, 0.33, 0.6]],
      "triangle",
      0.11
    );
  },
  lose: (ctx, out, t) => {
    notes(ctx, out, t, [[67, 0, 0.25], [63, 0.2, 0.25], [60, 0.4, 0.6]], "sine", 0.12);
  },
  draw: (ctx, out, t) => {
    notes(ctx, out, t, [[72, 0, 0.25], [67, 0.16, 0.25], [72, 0.32, 0.5]], "triangle", 0.1);
  },
  finish: (ctx, out, t) => {
    notes(ctx, out, t, [[67, 0, 0.18], [72, 0.12, 0.18], [79, 0.24, 0.6], [76, 0.24, 0.5]], "triangle", 0.1);
  },
};

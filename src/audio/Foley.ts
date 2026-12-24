export type FoleySound = 'whoosh' | 'chopWood' | 'chopStone' | 'chopSnow' | 'cloth' | 'creak' | 'crash' | 'thud' | 'clunk' | 'door'
  | 'thunder' | 'thunderClose' | 'crackle' | 'pop' | 'flare' | 'hiss' | 'howl' | 'growl' | 'snarl' | 'yelp' | 'bite'
  | 'shot' | 'pump' | 'shell' | 'dry' | 'sled';

type Synth = (t: number, noise: () => number) => number;

/** Each sound as a function of time in seconds. `noise` gives fresh white noise. */
const SOUNDS: Record<FoleySound, { seconds: number; level: number; make: () => Synth }> = {
  whoosh: {
    seconds: 0.34, level: 0.22,
    make: () => { const low = smoother(), sub = smoother(); return (t, n) => { const e = Math.sin(Math.PI * Math.min(1, t / 0.32)) ** 2; const w = n(); return (low(w, 0.1 + 0.18 * e) - sub(w, 0.03)) * e; }; },
  },
  chopWood: {
    seconds: 0.4, level: 0.85,
    make: () => {
      const crack = smoother(), pitch = 0.92 + Math.random() * 0.16;
      return (t, n) => Math.sin(2 * Math.PI * 150 * pitch * t) * Math.exp(-t * 26) * 0.9
        + Math.sin(2 * Math.PI * 415 * pitch * t) * Math.exp(-t * 42) * 0.5
        + Math.sin(2 * Math.PI * 960 * pitch * t) * Math.exp(-t * 75) * 0.25
        + crack(n(), 0.55) * Math.exp(-t * 95) * 1.1 + crack(n(), 0.3) * Math.exp(-t * 20) * 0.1;
    },
  },
  chopStone: {
    seconds: 0.5, level: 0.6,
    make: () => (t, n) => (Math.sin(2 * Math.PI * 2310 * t) + 0.7 * Math.sin(2 * Math.PI * 3720 * t) + 0.4 * Math.sin(2 * Math.PI * 5480 * t)) * Math.exp(-t * 24) * 0.4
      + n() * Math.exp(-t * 130) * 0.9 + Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 45) * 0.5,
  },
  chopSnow: {
    seconds: 0.35, level: 0.5,
    make: () => { const low = smoother(); return (t, n) => low(n(), 0.22) * Math.exp(-t * 17) * (0.6 + 0.4 * Math.random()) + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 28) * 0.4; },
  },
  // Fibres letting go one after another, faster and faster.
  creak: {
    seconds: 1.5, level: 0.5,
    make: () => {
      const low = smoother();
      let next = 0.02, since = 9, pitch = 300, force = 0;
      return (t, n) => {
        if (t > next) { since = 0; pitch = 180 + Math.random() * 420; force = 0.3 + 0.7 * Math.random(); next = t + (0.015 + Math.random() * 0.16) * (1.25 - t * 0.7); }
        since += 1 / 48000;
        return (Math.sin(2 * Math.PI * pitch * since) * 0.6 + low(n(), 0.4)) * Math.exp(-since * 70) * force * (0.35 + 0.65 * (t / 1.5));
      };
    },
  },
  // A long trunk and all its branches meeting deep snow.
  crash: {
    seconds: 2.2, level: 0.95,
    make: () => {
      const low = smoother(), air = smoother();
      return (t, n) => {
        const w = n();
        const twigs = Math.random() < 0.004 * Math.exp(-t * 2.2) ? (Math.random() - 0.5) * 2.4 : 0;
        return Math.sin(2 * Math.PI * (44 + 22 * Math.exp(-t * 9)) * t) * Math.exp(-t * 5) * 1.1
          + low(w, 0.07) * Math.exp(-t * 3.4) * 2.6 + air(w, 0.28) * Math.exp(-t * 2.4) * 0.45 + twigs;
      };
    },
  },
  thud: {
    seconds: 0.35, level: 0.55,
    make: () => { const low = smoother(); return (t, n) => Math.sin(2 * Math.PI * (72 + 40 * Math.exp(-t * 40)) * t) * Math.exp(-t * 19) + low(n(), 0.12) * Math.exp(-t * 22) * 0.9; },
  },
  // Dry hinges, then the weight of the door coming to rest.
  door: {
    seconds: 1, level: 0.4,
    make: () => {
      const wood = smoother(), body = smoother();
      let phase = 0;
      const pitch = 95 + Math.random() * 40;
      return (t, n) => {
        phase += (pitch * (1 + 0.5 * Math.sin(t * 5) + 0.2 * Math.sin(t * 31))) / 48000;
        const squeal = wood(phase % 1 < 0.12 ? 1 : -0.1, 0.35) * Math.sin(Math.PI * Math.min(1, t / 0.7)) * 0.5;
        const k = t - 0.72;
        return squeal + (k > 0 ? Math.sin(2 * Math.PI * 85 * k) * Math.exp(-k * 22) + body(n(), 0.2) * Math.exp(-k * 35) : 0);
      };
    },
  },
  clunk: {
    seconds: 0.3, level: 0.35,
    make: () => {
      const taps = [0, 0.045 + Math.random() * 0.03, 0.11 + Math.random() * 0.04].map((at) => ({ at, hz: 520 + Math.random() * 480 }));
      return (t) => taps.reduce((sum, { at, hz }) => sum + (t > at ? Math.sin(2 * Math.PI * hz * (t - at)) * Math.exp(-(t - at) * 70) : 0), 0);
    },
  },
  // A scatter of small dry snaps, a few of them hard. The steady burn underneath is FireBed.
  crackle: {
    seconds: 1.8, level: 0.6,
    make: () => {
      const low = smoother();
      let snap = 0, tone = 0.4, fade = 0.99;
      return (t, n) => {
        if (Math.random() < 0.0004) { snap = 0.2 + Math.random() ** 3 * 1.8; tone = 0.2 + Math.random() * 0.55; fade = 0.982 + Math.random() * 0.013; }
        snap *= fade;
        return low(n(), tone) * snap * Math.sin(Math.PI * Math.min(1, t / 1.8)) ** 0.4;
      };
    },
  },
  // Sap bursting: a hollow knock with a crack on the front.
  pop: {
    seconds: 0.22, level: 0.7,
    make: () => { const crack = smoother(), pitch = 260 + Math.random() * 240; return (t, n) => crack(n(), 0.6) * Math.exp(-t * 170) * 1.3 + Math.sin(2 * Math.PI * pitch * t * (1 - t * 0.8)) * Math.exp(-t * 55) * 0.6; },
  },
  flare: {
    seconds: 1.3, level: 0.6,
    make: () => { const low = smoother(), sub = smoother(); return (t, n) => { const e = Math.min(1, t * 7) * Math.exp(-t * 3.2); const w = n(); return (low(w, 0.03 + 0.12 * e) * 1.6 + sub(w, 0.008) * 3) * e * (1 + 0.35 * Math.sin(t * 70 + 9 * Math.sin(t * 13))); }; },
  },
  hiss: {
    seconds: 1.4, level: 0.35,
    make: () => { const low = smoother(); return (t, n) => { const w = n(); return (w - low(w, 0.35)) * Math.min(1, t * 30) * Math.exp(-t * 3.4) * (0.7 + 0.3 * Math.random()); }; },
  },
  // Far thunder is all roll; close thunder tears first and rolls after.
  thunder: { seconds: 6.5, level: 0.8, make: () => rumble(6.5, false) },
  thunderClose: { seconds: 6, level: 0.95, make: () => rumble(6, true) },
  howl: {
    seconds: 3.6, level: 0.5,
    make: () => {
      const base = 0.88 + Math.random() * 0.3, air = smoother(), wobble = 4.5 + Math.random() * 1.5;
      let phase = 0;
      return (t, n) => {
        const rise = 1 - Math.exp(-t * 5), fall = Math.max(0, t - 2.3) / 1.3;
        phase += ((290 + 250 * rise - 190 * fall * fall) * base * (1 + 0.008 * Math.sin(t * wobble * 6.28) * Math.min(1, t))) / 48000;
        const p = phase * 2 * Math.PI;
        const voice = Math.sin(p) + 0.32 * Math.sin(2 * p) + 0.14 * Math.sin(3 * p) + 0.05 * Math.sin(4 * p);
        return (voice + air(n(), 0.12) * 0.25) * Math.min(1, t * 3.5) * Math.max(0, 1 - fall) ** 1.4;
      };
    },
  },
  growl: { seconds: 1.6, level: 0.42, make: () => throat(74 + Math.random() * 16, 1.6, 0.16) },
  snarl: { seconds: 0.7, level: 0.62, make: () => throat(105 + Math.random() * 25, 0.7, 0.34) },
  yelp: {
    seconds: 0.42, level: 0.55,
    make: () => {
      const high = 820 + Math.random() * 180;
      let phase = 0;
      return (t) => {
        const second = t > 0.19, u = second ? t - 0.19 : t;
        phase += (high * (second ? 0.82 : 1) * (1.25 - 1.9 * u)) / 48000;
        const p = phase * 2 * Math.PI;
        return (Math.sin(p) + 0.4 * Math.sin(2 * p) + 0.2 * Math.sin(3 * p)) * Math.sin(Math.PI * Math.min(1, u / 0.18)) * (second ? 0.6 : 1);
      };
    },
  },
  bite: {
    seconds: 0.3, level: 0.75,
    make: () => { const low = smoother(), rip = smoother(); return (t, n) => { const w = n(); return low(w, 0.6) * Math.exp(-t * 130) + Math.sin(2 * Math.PI * 95 * t) * Math.exp(-t * 26) + rip(w, 0.25) * Math.exp(-(((t - 0.09) / 0.05) ** 2)) * 0.6; }; },
  },
  // A hard crack, a deep push of air, then the valley giving it back.
  shot: {
    seconds: 2.4, level: 1,
    make: () => {
      const body = smoother(), tail = smoother(), far = smoother();
      return (t, n) => {
        const w = n(), echo = (at: number, size: number) => (t > at ? size * Math.min(1, (t - at) * 40) * Math.exp(-(t - at) * 4.5) : 0);
        return w * Math.exp(-t * 70) * 1.2 + body(w, 0.22) * Math.exp(-t * 16) * 2.6 + Math.sin(2 * Math.PI * (52 + 60 * Math.exp(-t * 35)) * t) * Math.exp(-t * 11) * 1.5
          + tail(w, 0.09) * Math.exp(-t * 4) * 1.1 + far(w, 0.05) * (echo(0.32, 1.1) + echo(0.62, 0.7) + echo(1.05, 0.45));
      };
    },
  },
  // Back, then forward and home.
  pump: {
    seconds: 0.55, level: 0.5,
    make: () => {
      const rub = smoother(), hits = [[0.05, 1500, 0.5], [0.16, 1050, 1], [0.3, 1700, 0.45], [0.42, 1250, 1.1]];
      return (t, n) => hits.reduce((sum, [at, hz, size]) => {
        const k = t - at;
        return k < 0 ? sum : sum + size * (Math.sin(6.283 * hz * k) * 0.35 + Math.sin(6.283 * hz * 2.37 * k) * 0.25 + n() * 0.7) * Math.exp(-k * 110);
      }, 0) + rub(n(), 0.35) * 0.16 * (Math.exp(-(((t - 0.11) / 0.04) ** 2)) + Math.exp(-(((t - 0.36) / 0.045) ** 2)));
    },
  },
  shell: {
    seconds: 0.2, level: 0.32,
    make: () => { const low = smoother(); return (t, n) => low(n(), 0.4) * Math.exp(-(((t - 0.04) / 0.02) ** 2)) * 0.7 + (t > 0.09 ? (Math.sin(6.283 * 1900 * (t - 0.09)) * 0.6 + n() * 0.5) * Math.exp(-(t - 0.09) * 120) : 0); },
  },
  dry: { seconds: 0.12, level: 0.3, make: () => (t, n) => (Math.sin(6.283 * 2300 * t) * 0.5 + n() * 0.6) * Math.exp(-t * 110) },
  // Runners hissing over a stretch of snow.
  sled: {
    seconds: 0.9, level: 0.26,
    make: () => { const low = smoother(), sub = smoother(); return (t, n) => { const w = n(); return (low(w, 0.3) - sub(w, 0.05)) * Math.sin(Math.PI * Math.min(1, t / 0.9)) * (0.75 + 0.25 * Math.sin(t * 60 + 5 * Math.sin(t * 17))); }; },
  },
  cloth: {
    seconds: 0.75, level: 0.3,
    make: () => { const low = smoother(); return (t, n) => low(n(), 0.3) * (Math.exp(-(((t - 0.12) / 0.07) ** 2)) + 0.7 * Math.exp(-(((t - 0.42) / 0.1) ** 2))); },
  },
};
const VARIANTS = 3;

/** One-off sounds for actions, synthesised at start-up like the footsteps. */
export class Foley {
  readonly output: GainNode;
  private buffers = {} as Record<FoleySound, AudioBuffer[]>;

  constructor(private ctx: BaseAudioContext) {
    this.output = ctx.createGain();
    // Made one at a time between frames, because all of them at once would freeze the game for a moment.
    const names = Object.keys(SOUNDS) as FoleySound[];
    for (const name of names) this.buffers[name] = [];
    const waiting = Array.from({ length: VARIANTS }, () => names).flat();
    const makeNext = () => {
      const name = waiting.shift();
      if (!name) return;
      this.buffers[name].push(render(ctx, SOUNDS[name]));
      setTimeout(makeNext, 30);
    };
    makeNext();
  }

  /** `pan` runs from -1, hard left, to 1. */
  play(name: FoleySound, loudness: number, pan = 0): void {
    const source = this.ctx.createBufferSource();
    const made = this.buffers[name];
    if (!made.length) made.push(render(this.ctx, SOUNDS[name]));
    source.buffer = made[Math.floor(Math.random() * made.length)];
    source.playbackRate.value = 0.93 + Math.random() * 0.14;
    const gain = this.ctx.createGain();
    gain.gain.value = loudness;
    const side = this.ctx.createStereoPanner();
    side.pan.value = pan;
    source.connect(gain).connect(side).connect(this.output);
    source.start();
  }
}

/** Several overlapping booms, each duller than the last. */
function rumble(seconds: number, close: boolean): Synth {
  const deep = smoother(), deeper = smoother(), tear = smoother();
  const booms = Array.from({ length: close ? 6 : 5 }, (_, i) => ({ at: (close ? 0.05 : 0.2) + i * (0.35 + Math.random() * 0.55), size: (0.5 + Math.random() * 0.7) * 0.86 ** i }));
  let crack = 0;
  return (t, n) => {
    const w = n();
    let swell = 0;
    for (const b of booms) if (t > b.at) swell += b.size * Math.min(1, (t - b.at) * (close ? 30 : 7)) * Math.exp(-(t - b.at) * 1.5);
    const roll = deeper(deep(w, 0.018), 0.03) * 15 * swell;
    if (!close) return roll * Math.min(1, (seconds - t) * 1.5);
    if (Math.random() < 0.004 * Math.exp(-t * 4)) crack = 1;
    crack *= 0.997;
    return (roll + tear(w, 0.45) * (crack * 0.7 + Math.exp(-t * 9)) * Math.exp(-t * 2.2) * 1.3) * Math.min(1, (seconds - t) * 1.5);
  };
}

/** A low, uneven rattle through a closed or open throat. */
function throat(pitch: number, seconds: number, open: number): Synth {
  const low = smoother(), mouth = smoother();
  let phase = 0;
  return (t, n) => {
    phase += (pitch * (1 + 0.09 * Math.sin(t * 21) + 0.05 * Math.sin(t * 47))) / 48000;
    const pulse = Math.exp(-(phase % 1) * 5) * (0.75 + 0.25 * Math.sin(t * 160));
    return mouth(pulse * 1.4 - 0.4 + low(n(), 0.5) * 0.55 * pulse, open) * Math.sin(Math.PI * Math.min(1, t / seconds)) ** 0.6;
  };
}

/** A one-pole low-pass: small amounts are dull, large amounts are bright. */
function smoother() {
  let y = 0;
  return (x: number, amount: number) => (y += (x - y) * amount);
}

function render(ctx: BaseAudioContext, { seconds, level, make }: (typeof SOUNDS)[FoleySound]): AudioBuffer {
  const n = Math.floor(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const out = buffer.getChannelData(0);
  const synth = make();
  const noise = () => Math.random() * 2 - 1;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / ctx.sampleRate;
    out[i] = synth(t, noise) * Math.min(1, t * 1500) * Math.min(1, (seconds - t) * 40);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= level / peak;
  return buffer;
}

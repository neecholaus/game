export type FoleySound = 'whoosh' | 'chopWood' | 'chopStone' | 'chopSnow' | 'cloth' | 'creak' | 'crash' | 'thud' | 'clunk';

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
  clunk: {
    seconds: 0.3, level: 0.35,
    make: () => {
      const taps = [0, 0.045 + Math.random() * 0.03, 0.11 + Math.random() * 0.04].map((at) => ({ at, hz: 520 + Math.random() * 480 }));
      return (t) => taps.reduce((sum, { at, hz }) => sum + (t > at ? Math.sin(2 * Math.PI * hz * (t - at)) * Math.exp(-(t - at) * 70) : 0), 0);
    },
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
    for (const name of Object.keys(SOUNDS) as FoleySound[]) {
      this.buffers[name] = Array.from({ length: VARIANTS }, () => render(ctx, SOUNDS[name]));
    }
  }

  play(name: FoleySound, loudness: number): void {
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffers[name][Math.floor(Math.random() * VARIANTS)];
    source.playbackRate.value = 0.93 + Math.random() * 0.14;
    const gain = this.ctx.createGain();
    gain.gain.value = loudness;
    source.connect(gain).connect(this.output);
    source.start();
  }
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

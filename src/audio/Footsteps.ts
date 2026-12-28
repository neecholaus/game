import { bufferOf, type Made } from './Foley';
import type { Space, Spot } from './Space';

export type Surface = 'snow' | 'deepSnow' | 'ice' | 'rock' | 'grass' | 'boards';

interface Recipe {
  seconds: number;
  /** Tiny crunches scattered through the step. */
  grains: number;
  grainMs: [number, number];
  /** 0 is dull, 1 is crisp. */
  crisp: number;
  /** Low body of the step: level and pitch. */
  thump: number;
  thumpHz: number;
  /** Continuous scrape under the grains. */
  scrape: number;
  /** Everything above this pitch is muffled, in hertz. */
  soften: number;
  level: number;
}

/** Tune or add a surface here. */
const RECIPES: Record<Surface, Recipe> = {
  snow: { seconds: 0.4, grains: 190, grainMs: [5, 17], crisp: 0.32, thump: 0.13, thumpHz: 75, scrape: 0.13, soften: 2900, level: 0.38 },
  deepSnow: { seconds: 0.56, grains: 230, grainMs: [8, 26], crisp: 0.2, thump: 0.17, thumpHz: 60, scrape: 0.18, soften: 2000, level: 0.44 },
  ice: { seconds: 0.24, grains: 14, grainMs: [1, 4], crisp: 0.9, thump: 0.55, thumpHz: 150, scrape: 0.05, soften: 6000, level: 0.5 },
  rock: { seconds: 0.22, grains: 34, grainMs: [1, 5], crisp: 0.75, thump: 0.5, thumpHz: 115, scrape: 0.08, soften: 5000, level: 0.55 },
  grass: { seconds: 0.3, grains: 70, grainMs: [3, 12], crisp: 0.3, thump: 0.3, thumpHz: 82, scrape: 0.16, soften: 2300, level: 0.3 },
  boards: { seconds: 0.26, grains: 10, grainMs: [2, 7], crisp: 0.45, thump: 0.9, thumpHz: 92, scrape: 0.05, soften: 2600, level: 0.5 },
};
/** How many of each are made. */
export const STEPS = 6;
export const SURFACES = Object.keys(RECIPES) as Surface[];
export const step = (surface: Surface, rate: number): Float32Array => synthesise(RECIPES[surface], rate);

/** Which sound a patch of ground makes. */
export function surfaceOf(ground: { ice: number; rock: number; snowDepth: number; bare?: number; indoors?: boolean }): Surface {
  if (ground.indoors) return 'boards';
  if (ground.ice > 0) return 'ice';
  if (ground.rock > 0.5) return 'rock';
  if ((ground.bare ?? 0) > 0.5) return 'grass';
  return ground.snowDepth > 0.33 ? 'deepSnow' : 'snow';
}

/** Footsteps synthesised once at start-up, then played back with small random changes. */
export class Footsteps {
  readonly output: GainNode;
  private sounds = {} as Record<Surface, AudioBuffer[]>;
  private last = -1;

  constructor(private ctx: BaseAudioContext, private space: Space, made: Made<Surface>[], rate: number) {
    this.output = ctx.createGain();
    for (const surface of SURFACES) this.sounds[surface] = [];
    for (const { name, out } of made) void out.then((data) => this.sounds[name].push(bufferOf(ctx, data, rate)));
  }

  /** `strength` is about 0.6 walking and 1 running; `side` places left and right feet. Someone else's come `from` somewhere. */
  play(surface: Surface, strength: number, side: number, from?: Spot): void {
    const { length } = this.sounds[surface];
    if (!length) return;
    let pick = Math.floor(Math.random() * length);
    if (pick === this.last) pick = (pick + 1) % length;
    this.last = pick;
    const source = this.ctx.createBufferSource();
    source.buffer = this.sounds[surface][pick];
    source.playbackRate.value = 0.9 + Math.random() * 0.2;
    const gain = this.ctx.createGain();
    gain.gain.value = strength * (0.85 + Math.random() * 0.3);
    source.connect(gain);
    if (from) this.space.from(gain, from).connect(this.output);
    else {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = side * 0.12;
      gain.connect(pan).connect(this.output);
    }
    source.start();
  }
}

function synthesise(r: Recipe, rate: number): Float32Array {
  const n = Math.floor(r.seconds * rate);
  const out = new Float32Array(n);

  // Heel presses in, then the weight rolls onto the toe: two overlapping swells.
  const pressure = (t: number) => Math.exp(-(((t - 0.16) / 0.12) ** 2)) + 0.75 * Math.exp(-(((t - 0.5) / 0.2) ** 2));
  for (let g = 0; g < r.grains; g++) {
    const t = Math.random() * 0.92;
    const force = pressure(t) * (0.3 + 0.7 * Math.random() ** 2);
    const length = Math.floor(((r.grainMs[0] + Math.random() * (r.grainMs[1] - r.grainMs[0])) / 1000) * rate);
    const start = Math.floor(t * n);
    const smooth = 1 - Math.min(0.94, r.crisp * (0.5 + Math.random() * 0.6));
    let low = 0, slow = 0;
    for (let i = 0; i < length && start + i < n; i++) {
      const env = Math.sin((Math.PI * i) / length) ** 2;
      low += (Math.random() * 2 - 1 - low) * (1 - smooth);
      slow += (low - slow) * 0.06;
      out[start + i] += (low - slow) * env * force * 0.5;
    }
  }

  let scrape = 0, phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    scrape += (Math.random() * 2 - 1 - scrape) * 0.18;
    out[i] += scrape * pressure(t) * r.scrape;
    const seconds = i / rate;
    phase += (2 * Math.PI * r.thumpHz * (1 + 0.8 * Math.exp(-seconds * 45))) / rate;
    out[i] += Math.sin(phase) * Math.exp(-seconds * 26) * Math.min(1, seconds * 300) * r.thump;
    out[i] *= Math.min(1, (1 - t) * 12);
  }

  // Two gentle low-pass sweeps take the hiss off, and a short fade-in takes off the click.
  const pass = 1 - Math.exp((-2 * Math.PI * r.soften) / rate);
  let one = 0, two = 0;
  for (let i = 0; i < n; i++) {
    one += (out[i] - one) * pass;
    two += (one - two) * pass;
    out[i] = two * Math.min(1, i / (rate * 0.012));
  }

  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] *= r.level / peak;
  return out;
}

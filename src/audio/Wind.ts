import type { Soundscape } from './soundscapes';

interface Voice { gain: GainNode; filter: BiquadFilterNode }

/** Wind built from four filtered noise layers whose gusts drift independently. */
export class Wind {
  readonly output: GainNode;
  private rumble: Voice;
  private body: Voice;
  private whistle: Voice;
  private trees: Voice;
  private gust = 0.4;
  private gustTarget = 0.4;
  private untilNext = 0;

  constructor(private ctx: BaseAudioContext) {
    this.output = ctx.createGain();
    const noise = noiseLoop(ctx, 11);
    this.rumble = this.voice(noise, 'lowpass', 130, 0.5);
    this.body = this.voice(noise, 'bandpass', 380, 0.6);
    this.whistle = this.voice(noise, 'bandpass', 1050, 14);
    this.trees = this.voice(noise, 'bandpass', 3400, 0.5);
  }

  /** `strength` is the weather's wind, where 1 is a steady breeze. */
  update(strength: number, scape: Soundscape, dt: number): void {
    this.untilNext -= dt;
    if (this.untilNext <= 0) {
      this.untilNext = 1.5 + Math.random() * 5;
      this.gustTarget = Math.random() ** 1.5;
    }
    this.gust += (this.gustTarget - this.gust) * (1 - Math.exp(-0.7 * dt));
    // Storms get harsher more than they get louder.
    const level = Math.min(1.7, scape.wind * Math.sqrt(strength));
    const swell = 0.45 + this.gust * scape.gusts;
    this.set(this.rumble, 0.4 * level * scape.rumble * (0.7 + 0.3 * swell), 110 + 60 * this.gust);
    this.set(this.body, 0.5 * level * swell, (260 + 330 * this.gust) * scape.brightness);
    // The whistle only wakes at the top of a gust, and rises with it.
    this.set(this.whistle, 0.55 * level * scape.whistle * Math.max(0, swell - 0.6) ** 1.5, 700 + 650 * this.gust * scape.brightness);
    this.set(this.trees, 0.16 * level * scape.trees * swell ** 1.4, 2600 + 1700 * this.gust);
  }

  private set(v: Voice, gain: number, frequency: number): void {
    v.gain.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.35);
    v.filter.frequency.setTargetAtTime(frequency, this.ctx.currentTime, 0.4);
  }

  private voice(noise: AudioBuffer, type: BiquadFilterType, frequency: number, q: number): Voice {
    const source = this.ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.output);
    source.start(0, Math.random() * noise.duration);
    return { gain, filter };
  }
}

/** Stereo pink noise, with its tail folded into its head so the loop has no seam. */
export function noiseLoop(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(seconds * ctx.sampleRate);
  const fade = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const raw = new Float32Array(n + fade);
    let a = 0, b = 0, d = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.99765 * a + w * 0.099046;
      b = 0.963 * b + w * 0.2965164;
      d = 0.57 * d + w * 1.0526913;
      raw[i] = (a + b + d + w * 0.1848) * 0.2;
    }
    const out = buffer.getChannelData(c);
    out.set(raw.subarray(0, n));
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      out[i] = raw[i] * Math.sqrt(t) + raw[n + i] * Math.sqrt(1 - t);
    }
  }
  return buffer;
}

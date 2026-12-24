import type { Space, Spot } from './Space';
import { noiseLoop } from './Wind';

/** The steady part of a fire: a low breathing roar, a warm flutter, and a thin hiss of sap. */
export class FireBed {
  readonly output: GainNode;
  private mix: GainNode;
  private placed: ReturnType<Space['steady']>;
  private layers: { gain: GainNode; share: number; flutter: number }[];
  private until = 0;

  /** `flare` leaves out the roar and burns with a hard, spitting hiss. */
  constructor(private ctx: BaseAudioContext, private space: Space, flare = false) {
    this.output = ctx.createGain();
    this.mix = ctx.createGain();
    this.placed = space.steady(this.mix);
    this.placed.out.connect(this.output);
    const noise = noiseLoop(ctx, 7);
    this.layers = flare ? [
      this.layer(noise, 'bandpass', 900, 0.6, 0.22, 0.5),
      this.layer(noise, 'bandpass', 3100, 0.8, 0.4, 0.35),
      this.layer(noise, 'highpass', 6200, 0.5, 0.3, 0.6),
    ] : [
      this.layer(noise, 'lowpass', 150, 0.6, 1.5, 0.45),
      this.layer(noise, 'bandpass', 430, 0.7, 0.55, 0.7),
      this.layer(noise, 'highpass', 4200, 0.5, 0.1, 0.5),
    ];
  }

  /** `level` is how loud it is from here, 0 to about 1.5. */
  update(level: number, from: Spot, dt: number): void {
    this.placed.spot = from;
    this.space.put(this.placed, 0.05);
    this.until -= dt;
    if (this.until > 0) return;
    // Flames gulp air unevenly, a few times a second.
    this.until = 0.07 + Math.random() * 0.13;
    const now = this.ctx.currentTime;
    for (const l of this.layers) l.gain.gain.setTargetAtTime(level * l.share * (1 - l.flutter * Math.random()), now, 0.06);
  }

  private layer(noise: AudioBuffer, type: BiquadFilterType, frequency: number, q: number, share: number, flutter: number) {
    const source = this.ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.mix);
    source.start(0, Math.random() * noise.duration);
    return { gain, share, flutter };
  }
}

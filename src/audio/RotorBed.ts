import type { Space, Spot } from './Space';
import { noiseLoop } from './Wind';

/** A helicopter: the heavy beat of the blades, the wash of air under it, and a turbine's whine. */
export class RotorBed {
  readonly output: GainNode;
  private placed: ReturnType<Space['steady']>;
  private whine: GainNode;

  constructor(private ctx: BaseAudioContext, private space: Space) {
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    const mix = ctx.createGain();
    this.placed = space.steady(mix);
    this.placed.out.connect(this.output);
    const noise = ctx.createBufferSource(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), beat = ctx.createGain(), wash = ctx.createGain();
    noise.buffer = noiseLoop(ctx, 7); noise.loop = true;
    low.type = 'lowpass'; low.frequency.value = 190; low.Q.value = 1.6;
    high.type = 'bandpass'; high.frequency.value = 900; high.Q.value = 0.4;
    beat.gain.value = 1.5; wash.gain.value = 0.16;
    // Each blade passing: a quick rise and a slower fall.
    const wave = ctx.createWaveShaper(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    wave.curve = Float32Array.from({ length: 256 }, (_, i) => Math.max(0, (i / 255) * 2 - 1) ** 2 * 2 - 0.6);
    lfo.type = 'sawtooth'; lfo.frequency.value = -10.8;
    depth.gain.value = 2.4;
    lfo.connect(wave).connect(depth).connect(beat.gain);
    const soft = ctx.createGain(); soft.gain.value = 0.12; depth.connect(soft).connect(wash.gain);
    noise.connect(low).connect(beat).connect(mix);
    noise.connect(high).connect(wash).connect(mix);
    this.whine = ctx.createGain(); this.whine.gain.value = 0.012;
    for (const hz of [1180, 1193, 2370]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz; o.connect(this.whine); o.start(); }
    this.whine.connect(mix);
    noise.start(); lfo.start();
  }

  update(level: number, from: Spot): void {
    this.output.gain.setTargetAtTime(level, this.ctx.currentTime, 0.12);
    if (level < 0.001) return;
    this.placed.spot = from;
    this.space.put(this.placed, 0.05);
  }
}

import { noiseLoop } from './Wind';

/** Steady rain: a wide hiss with a softer patter underneath. */
export class RainBed {
  readonly output: GainNode;

  constructor(private ctx: BaseAudioContext) {
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    const noise = noiseLoop(ctx, 9);
    for (const [type, frequency, q, share] of [['highpass', 2600, 0.4, 0.55], ['bandpass', 950, 0.5, 0.4], ['lowpass', 260, 0.5, 0.35]] as const) {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = noise;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      gain.gain.value = share;
      source.connect(filter).connect(gain).connect(this.output);
      source.start(0, Math.random() * noise.duration);
    }
  }

  set level(v: number) { this.output.gain.setTargetAtTime(v, this.ctx.currentTime, 0.4); }
}

import type { Space, Spot } from './Space';
import { noiseLoop } from './Wind';

/** A two-stroke engine: a rough buzz that climbs with the revs, a thump under it, and the clatter of the track. */
export class EngineBed {
  readonly output: GainNode;
  private mix: GainNode;
  private placed: ReturnType<Space['steady']>;
  private voices: { osc: OscillatorNode; ratio: number }[];
  private body: BiquadFilterNode;
  private flutter: GainNode;
  private clatter: { gain: GainNode; filter: BiquadFilterNode };
  private miss = 0;

  constructor(private ctx: BaseAudioContext, private space: Space) {
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    this.mix = ctx.createGain();
    this.placed = space.steady(this.mix);
    this.placed.out.connect(this.output);
    this.body = ctx.createBiquadFilter();
    this.body.type = 'lowpass';
    this.body.Q.value = 1.1;
    this.flutter = ctx.createGain();
    this.body.connect(this.flutter).connect(this.mix);
    this.voices = ([['sawtooth', 1, 0.5], ['square', 0.5, 0.34], ['sawtooth', 2.02, 0.16]] as const).map(([type, ratio, share]) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = type;
      gain.gain.value = share;
      osc.connect(gain).connect(this.body);
      osc.start();
      return { osc, ratio };
    });
    const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    noise.buffer = noiseLoop(ctx, 5);
    noise.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    gain.gain.value = 0;
    noise.connect(filter).connect(gain).connect(this.mix);
    noise.start();
    this.clatter = { gain, filter };
  }

  /** `level` is how loud it is from here, `revs` 0 idling to 1 flat out, `pace` how fast the track runs, 0 to 1. */
  update(level: number, revs: number, pace: number, from: Spot, dt: number): void {
    const now = this.ctx.currentTime;
    this.output.gain.setTargetAtTime(level, now, 0.06);
    if (level < 0.001) return;
    this.placed.spot = from;
    this.space.put(this.placed, 0.05);
    // It never quite runs evenly, least of all at idle.
    if ((this.miss -= dt) <= 0) {
      this.miss = 0.05 + Math.random() * 0.12;
      const rough = (1 - revs) * 0.09 + 0.02, hz = (44 + 128 * revs) * (1 + (Math.random() - 0.5) * rough);
      for (const v of this.voices) v.osc.frequency.setTargetAtTime(hz * v.ratio, now, 0.05);
      this.flutter.gain.setTargetAtTime(0.75 + 0.25 * Math.random() * (1.2 - revs), now, 0.03);
    }
    this.body.frequency.setTargetAtTime(330 + 1900 * revs, now, 0.08);
    this.clatter.filter.frequency.setTargetAtTime(700 + 1500 * pace, now, 0.1);
    this.clatter.gain.gain.setTargetAtTime(0.42 * pace + 0.04, now, 0.1);
  }
}

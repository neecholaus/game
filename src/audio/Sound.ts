import { CONFIG } from '../config';
import { EngineBed } from './EngineBed';
import { RotorBed } from './RotorBed';
import { FireBed } from './FireBed';
import { benches } from '../workshop/workshop';
import { Foley, SOUNDS, VARIANTS, type FoleySound } from './Foley';
import { Footsteps, STEPS, SURFACES, type Surface } from './Footsteps';
import { RainBed } from './RainBed';
import { soundscapeFor, type Soundscape } from './soundscapes';
import { Space, type Spot } from './Space';
import { Wind } from './Wind';

/** Samples a second in what is made here. The browser fits it to the speakers. */
const RATE = 48000;

/**
 * Everything audible. Browsers block sound until the first key or click, so the
 * audio graph is only built then. Changing area eases between soundscapes.
 */
export class Sound {
  /** Begun as the page loads, so that they are there by the first click. Those most needed first. */
  private walked = Array.from({ length: STEPS }, () => SURFACES).flat().map((name) => ({ name, out: benches.sounds.ask('step', { surface: name, rate: RATE }) }));
  private sounds = Array.from({ length: VARIANTS }, () => Object.keys(SOUNDS) as FoleySound[]).flat().map((name) => ({ name, out: benches.sounds.ask('sound', { name, rate: RATE }) }));
  /** When everything has been made. */
  readonly ready = Promise.all([...this.walked, ...this.sounds].map((s) => s.out));
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private echo!: GainNode;
  private wind!: Wind;
  private space!: Space;
  private steps!: Footsteps;
  private foley!: Foley;
  private fire!: FireBed;
  private flare!: FireBed;
  private flareLevel = 0;
  private flareAt: Spot = { x: 0, z: 0 };
  private rainBed!: RainBed;
  private engine!: EngineBed;
  private rotor!: RotorBed;
  private blades = { level: 0, at: { x: 0, z: 0 } as Spot };
  private motor = { level: 0, revs: 0, pace: 0, at: { x: 0, z: 0 } as Spot };
  /** How hard it is raining, 0 to 1. */
  rain = 0;
  /** 0 in the open, 1 behind shut doors. */
  indoors = 0;
  private outside!: BiquadFilterNode;
  private fireLevel = 0;
  private fireAt: Spot = { x: 0, z: 0 };
  /** How much is shut out between him and a place, 0 to 1. */
  muffled: (spot: Spot) => number = () => 0;
  private scape: Soundscape = soundscapeFor('');
  private target: Soundscape = this.scape;
  private muted = false;
  /** Set by the player. */
  volume = 1;
  /** Hold everything where it is. */
  hold(on: boolean): void { if (on) void this.ctx?.suspend(); else void this.ctx?.resume(); this.held = on; }
  private held = false;

  constructor() {
    const unlock = () => {
      if (!this.ctx) this.build();
      if (!document.hidden && !this.held) void this.ctx!.resume();
    };
    addEventListener('keydown', unlock);
    addEventListener('pointerdown', unlock);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend(); else if (!this.held) void this.ctx?.resume();
    });
  }

  setArea(name: string): void { this.target = soundscapeFor(name); }

  /** Returns true when sound is now off. */
  toggleMute(): boolean { return (this.muted = !this.muted); }

  footstep(surface: Surface, strength: number, side: number, from?: Spot): void {
    if (this.ctx?.state === 'running') this.steps.play(surface, strength, side, from);
  }

  /** Where his ears are and which way the view faces, each frame. */
  listen(at: { x: number; y: number; z: number }, ahead: { x: number; y: number; z: number }): void { if (this.ctx) this.space.listen(at, ahead); }

  /** How loud the nearest blaze is from here, and where it is. */
  setFire(level: number, from: Spot): void { this.fireLevel = level; this.fireAt = from; }

  /** The same for the nearest burning flare. */
  setFlare(level: number, from: Spot): void { this.flareLevel = level; this.flareAt = from; }

  /** The engine he is riding on. */
  setEngine(level: number, revs: number, pace: number, at: Spot): void { this.motor = { level, revs, pace, at }; }

  /** The helicopter, from wherever it is. */
  setRotor(level: number, at: Spot): void { this.blades = { level, at }; }

  play(name: FoleySound, loudness = 1, from?: Spot, follow = false): void {
    if (this.ctx?.state === 'running') this.foley.play(name, loudness, from, follow);
  }

  update(windStrength: number, dt: number): void {
    if (!this.ctx) return;
    const ease = 1 - Math.exp(-0.6 * dt);
    const next = { ...this.scape };
    for (const k of Object.keys(next) as (keyof Soundscape)[]) next[k] += (this.target[k] - next[k]) * ease;
    this.scape = next;

    const now = this.ctx.currentTime;
    const { master, wind, footsteps, actions, fire, rain } = CONFIG.audio;
    this.master.gain.setTargetAtTime(this.muted ? 0 : master * this.volume, now, 0.15);
    // Walls take the edge off everything outside.
    this.wind.output.gain.setTargetAtTime(wind * (1 - 0.45 * this.indoors), now, 0.15);
    this.outside.frequency.setTargetAtTime(18000 * 0.022 ** this.indoors, now, 0.15);
    this.steps.output.gain.setTargetAtTime(footsteps * next.footsteps, now, 0.1);
    this.foley.output.gain.setTargetAtTime(actions, now, 0.1);
    this.echo.gain.setTargetAtTime(next.echo * (1 - this.indoors), now, 0.3);
    this.wind.update(windStrength, next, dt);
    this.rainBed.level = this.rain * rain;
    this.fire.update(this.fireLevel * fire, this.fireAt, dt);
    this.flare.update(this.flareLevel * fire, this.flareAt, dt);
    this.engine.update(this.motor.level * CONFIG.audio.engine, this.motor.revs, this.motor.pace, this.motor.at, dt);
    this.rotor.update(this.blades.level * CONFIG.audio.engine, this.blades.at);
  }

  private build(): void {
    const ctx = (this.ctx = new AudioContext());
    this.wind = new Wind(ctx);
    this.space = new Space(ctx);
    this.space.muffled = (spot) => this.muffled(spot);
    this.steps = new Footsteps(ctx, this.space, this.walked, RATE);
    this.foley = new Foley(ctx, this.space, this.sounds, RATE);
    this.fire = new FireBed(ctx, this.space);
    this.flare = new FireBed(ctx, this.space, true);
    this.rainBed = new RainBed(ctx);
    this.engine = new EngineBed(ctx, this.space);
    this.rotor = new RotorBed(ctx, this.space);
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 8;
    this.master.connect(limiter).connect(ctx.destination);
    this.outside = ctx.createBiquadFilter();
    this.outside.type = 'lowpass';
    this.outside.frequency.value = 18000;
    this.outside.connect(this.master);
    this.wind.output.connect(this.outside);
    this.fire.output.connect(this.master);
    this.flare.output.connect(this.master);
    this.engine.output.connect(this.master);
    this.rotor.output.connect(this.master);
    this.rainBed.output.connect(this.outside);
    this.steps.output.connect(this.master);
    this.foley.output.connect(this.master);

    const space = ctx.createConvolver();
    space.buffer = openAir(ctx);
    this.echo = ctx.createGain();
    this.echo.gain.value = 0;
    this.foley.output.connect(this.echo);
    this.steps.output.connect(this.echo).connect(space).connect(this.master);
  }
}

/** A sparse, late, darkening echo: hillsides rather than a room. */
function openAir(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * 1.8);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const out = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      low += (Math.random() * 2 - 1 - low) * (0.05 + 0.3 * Math.exp(-t * 4));
      out[i] = low * Math.exp(-t * 3.2) * Math.min(1, Math.max(0, (t - 0.09) * 8));
    }
  }
  return buffer;
}

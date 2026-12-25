import { CONFIG } from '../config';
import { clamp, lerp, smoothstep, wrapAngle } from '../core/math';

/** Getting out of the way: a low lunge to any side, or at a run a roll over one shoulder. */
export class Dodge {
  /** The one under way: which way it goes, how far through it is, and whether it is a roll. */
  now: { way: number; t: number; roll: boolean; speed: number } | null = null;
  /** Seconds left in which nothing can take hold of him. */
  private clear = 0;
  private wait = 0;

  get evades(): boolean { return this.clear > 0; }
  get ready(): boolean { return !this.now && this.wait <= 0; }

  start(way: number, roll: boolean, slowed: number): void {
    const c = CONFIG.dodge, seconds = roll ? c.rollSeconds : c.stepSeconds;
    // The pace falls away towards the end, so the peak is more than the average.
    this.now = { way, t: 0, roll, speed: ((roll ? c.rollMetres : c.stepMetres) / seconds) * 1.22 * (1 - slowed * 0.35) };
    this.clear = seconds * c.evades;
    this.wait = seconds + c.between;
  }

  stop(): void { this.now = null; }

  /** True on the frame a roll comes down on the shoulder. */
  update(dt: number): boolean {
    this.clear -= dt; this.wait -= dt;
    if (!this.now) return false;
    const was = this.now.t;
    this.now.t += dt / (this.now.roll ? CONFIG.dodge.rollSeconds : CONFIG.dodge.stepSeconds);
    const down = this.now.roll && was < 0.36 && this.now.t >= 0.36;
    if (this.now.t >= 1) this.now = null;
    return down;
  }

  /** How fast it carries him, metres a second. */
  get pace(): number { const d = this.now!; return d.speed * lerp(1, d.roll ? 0.45 : 0.3, smoothstep(0.45, 1, d.t)); }

  /** For the animator. `off` is which way it goes from where he faces. */
  pose(heading: number): { t: number; roll: boolean; off: number } | null { return this.now && { t: clamp(this.now.t), roll: this.now.roll, off: wrapAngle(this.now.way - heading) }; }
}

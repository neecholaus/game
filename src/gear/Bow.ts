import { clamp, smoothstep } from '../core/math';
import { Firearm, type FirearmNumbers } from './Firearm';

export interface BowNumbers extends FirearmNumbers {
  /** To full draw, and how long he holds it there before his arms start to shake, and give out. */
  drawSeconds: number; holdSeconds: number; tiresSeconds: number;
  /** The least draw an arrow leaves at, however quick the click. */
  least: number;
  /** Metres a second at full draw. */
  speed: number;
}

/** A bow: hold to draw, let go to loose. The arrow on the string is what would be in the chamber. */
export class Bow extends Firearm {
  /** How far back the string is, 0 to 1. */
  pull = 0;
  /** What the last arrow left with, 0 to 1. */
  loosed = 0;
  /** Seconds at full draw. Below nothing once let down, until the button comes up. */
  private held = 0;
  private wanted = false;
  private drawing = false;
  private nocking: number | null = null;

  constructor(readonly numbers: BowNumbers) { super(numbers); }

  get loading(): boolean { return this.nocking !== null; }
  get idle(): boolean { return this.nocking === null; }
  get slide(): number { return this.pull; }
  get feeding(): number | null { return this.nocking === null ? null : clamp(this.nocking / this.numbers.loadSeconds); }
  /** How much his arms shake with holding it, 0 to 1. */
  get strain(): number { return smoothstep(this.numbers.holdSeconds, this.numbers.tiresSeconds, this.held); }
  /** The string eases in as it comes back. */
  get drawn(): number { return smoothstep(0, 1, this.pull); }

  protected settle(): void { this.pull = this.held = 0; this.drawing = this.wanted = false; this.nocking = null; }

  /** Called each moment the button is down. */
  trigger(): void {
    if (this.nocking !== null) return;
    if (this.chambered) { this.wanted = true; if (!this.drawing && this.held >= 0) { this.drawing = true; this.onCycle(); } }
    else if (this.hasMore()) this.reload();
    else if (this.sinceShot > 0.6) { this.sinceShot = 0.3; this.onDry(); }
  }

  reload(): void { if (this.idle && !this.chambered && this.hasMore()) this.nocking = 0; }
  /** Let the string down without loosing. It stays down until the button comes up. */
  letDown(): boolean { if (!this.drawing) return false; this.drawing = false; this.held = -1; return true; }
  stop(): void { this.letDown(); this.held = 0; this.nocking = null; this.wanted = false; }
  breakOff(): boolean { return false; }

  update(dt: number): void {
    this.sinceShot += dt;
    const { drawSeconds, least, tiresSeconds, loadSeconds } = this.numbers;
    if (this.drawing) {
      if (this.wanted || this.pull < least) {
        this.pull = Math.min(1, this.pull + dt / drawSeconds);
        if (this.pull >= 1) this.held += dt;
        if (this.held > tiresSeconds) this.letDown();
      } else this.loose();
    } else {
      this.pull = Math.max(0, this.pull - dt / 0.3);
      // Still holding the button after letting it down does not start it again.
      if (!this.wanted) this.held = 0; 
    }
    this.wanted = false;
    if (this.nocking !== null) {
      this.nocking += dt;
      if (this.nocking >= loadSeconds) { this.nocking = null; if (this.takeRound()) { this.chambered = true; this.onInsert(); } }
    } else if (!this.chambered && this.sinceShot > 0.4 && this.loosed > 0 && this.hasMore()) { this.loosed = 0; this.nocking = 0; }
  }

  private loose(): void {
    this.loosed = this.pull;
    this.drawing = this.chambered = false;
    this.pull = this.held = 0;
    this.sinceShot = 0;
    this.onFire();
  }
}

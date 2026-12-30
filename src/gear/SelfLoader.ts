import { clamp, smoothstep } from '../core/math';
import { Firearm, LEAD, type FirearmNumbers, type Handling } from './Firearm';

/** When each thing happens while loading, as shares of the whole. The hands in holds.ts and the sounds both go by these. */
export const LOADING = { shift: 0.05, out: 0.17, toss: 0.27, pouch: 0.42, in: 0.66, slap: 0.765, back: 0.86, home: 0.91 };
const STEPS = Object.entries(LOADING).filter(([what]) => what !== 'toss') as [Handling, number][];

/** How the action is worked on a fresh magazine: a catch struck with the palm, or a slide or handle drawn back and let go. */
export type Action = 'catch' | 'slide' | 'handle';

/** Anything fed from a magazine or a box: it cocks itself after each shot, and is loaded all in one go. */
export class SelfLoader extends Firearm {
  private time = 0;
  private doing: 'nothing' | 'fired' | 'loading' = 'nothing';
  private tossed = false;
  private seated = false;
  private empty = false;
  private heard = 0;
  /** Seconds since the trigger was last held, and whether this pull has clicked on nothing already. */
  private pulled = 9;
  private clicked = false;
  private get cycle(): number { return this.numbers.cycleSeconds ?? 0.17; }
  constructor(numbers: FirearmNumbers, readonly action: Action) { super(numbers); }

  get loading(): boolean { return this.doing === 'loading'; }
  get idle(): boolean { return this.doing === 'nothing'; }
  get full(): boolean { return this.stored >= this.numbers.holds; }
  get cocks(): boolean { return this.empty; }
  get feeding(): number | null { return this.doing === 'loading' ? clamp(this.time / this.numbers.loadSeconds) : null; }
  get slide(): number {
    const t = this.sinceShot, c = this.cycle / 0.17, kick = t < 0.13 * c ? smoothstep(0, 0.03 * c, t) * (1 - smoothstep(0.06 * c, 0.13 * c, t)) : 0;
    if (this.chambered || (this.stored === 0 && t <= 0.03)) return kick;
    // It stays back on an empty magazine until he sends it home on a fresh one. A handle rests forward, and is drawn.
    if (this.action !== 'handle') return this.stored === 0 || this.doing === 'loading' ? 1 : 0;
    return this.doing === 'loading' ? smoothstep(LOADING.back - 0.055, LOADING.back, this.feeding!) : 0;
  }
  get magazine(): 'home' | 'hand' | 'none' {
    const p = this.feeding;
    return p === null || this.seated || p < LOADING.out ? 'home' : p < LOADING.toss || p > LOADING.pouch ? 'hand' : 'none';
  }

  trigger(): void {
    this.pulled = 0;
    if (this.doing !== 'nothing') return;
    if (!this.chambered) { if (!this.clicked) { this.clicked = true; this.onDry(); } return; }
    this.sinceShot = 0;
    this.doing = 'fired';
    this.time = 0;
    this.chambered = this.stored > 0;
    if (this.chambered) this.stored--;
    this.onFire();
    this.onEject();
  }

  reload(): void {
    if (this.doing !== 'nothing' || this.full || !this.hasMore()) return;
    this.doing = 'loading';
    this.time = this.heard = 0;
    this.tossed = this.seated = false;
    this.empty = !this.chambered;
  }

  /** Rounds only leave the pack as the magazine seats, so stopping early loses nothing. After that it is as good as done. */
  stop(): void {
    if (this.doing !== 'loading') return;
    if (this.seated && !this.chambered) { this.cock(); this.onHandling('home'); }
    this.doing = 'nothing';
  }
  /** Whatever it held it keeps. An empty gun goes on loading. */
  breakOff(): boolean {
    if (this.doing !== 'loading') return false;
    if (this.chambered) { this.stop(); return true; }
    return this.seated;
  }
  private cock(): void { if (!this.chambered && this.stored > 0) { this.stored--; this.chambered = true; } }

  update(dt: number): void {
    this.sinceShot += dt;
    if ((this.pulled += dt) > 0.12) this.clicked = false;
    if (this.doing === 'nothing') return;
    this.time += dt;
    if (this.doing === 'fired') { if (this.time >= this.cycle - 0.004) this.doing = 'nothing'; return; }
    const p = this.feeding!;
    while (this.heard < STEPS.length && this.time + LEAD >= STEPS[this.heard][1] * this.numbers.loadSeconds) {
      const what = STEPS[this.heard++][0];
      // Only an empty gun needs its action working, and a catch is struck, not drawn.
      if (what === 'back' ? this.empty && this.action !== 'catch' : what === 'home' ? this.empty : true) this.onHandling(what);
    }
    if (!this.tossed && p >= LOADING.toss) { this.tossed = true; this.onToss(); }
    if (!this.seated && p >= LOADING.in) {
      this.seated = true;
      while (this.stored < this.numbers.holds && this.takeRound()) this.stored++;
    }
    if (p >= LOADING.home) this.cock();
    if (p >= 1) this.doing = 'nothing';
  }

  protected settle(): void { this.doing = 'nothing'; }
}

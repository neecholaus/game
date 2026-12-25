import { clamp, smoothstep } from '../core/math';
import { Firearm } from './Firearm';

/** Anything fed from a magazine or a box: it cocks itself after each shot, and is loaded all in one go. */
export class SelfLoader extends Firearm {
  private time = 0;
  private doing: 'nothing' | 'fired' | 'loading' = 'nothing';
  private dropped = false;
  private seated = false;
  /** Seconds since the trigger was last held, and whether this pull has clicked on nothing already. */
  private pulled = 9;
  private clicked = false;
  private get cycle(): number { return this.numbers.cycleSeconds ?? 0.17; }

  get loading(): boolean { return this.doing === 'loading'; }
  get idle(): boolean { return this.doing === 'nothing'; }
  get full(): boolean { return this.stored >= this.numbers.holds; }
  get feeding(): number | null { return this.doing === 'loading' ? clamp(this.time / this.numbers.loadSeconds) : null; }
  get slide(): number {
    // It stays back on an empty magazine until a fresh one goes in.
    const t = this.sinceShot, c = this.cycle / 0.17, kick = t < 0.13 * c ? smoothstep(0, 0.03 * c, t) * (1 - smoothstep(0.06 * c, 0.13 * c, t)) : 0;
    const locked = !this.chambered && this.stored === 0 && t > 0.03 && !(this.doing === 'loading' && this.seated);
    if (locked) return 1;
    return this.doing === 'loading' && !this.chambered ? 1 - smoothstep(0.86, 0.92, this.feeding!) : kick;
  }
  /** Whether a magazine is in the grip. */
  get magazineIn(): boolean { return this.doing !== 'loading' || !this.dropped || this.seated; }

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
    this.time = 0;
    this.dropped = this.seated = false;
  }

  /** Rounds only leave the pack as the magazine seats, so stopping early loses nothing. After that it is as good as done. */
  stop(): void {
    if (this.doing !== 'loading') return;
    if (this.seated) this.cock();
    this.doing = 'nothing';
  }
  /** The old magazine stays, with whatever it held. An empty gun goes on loading. */
  breakOff(): boolean {
    if (this.doing !== 'loading') return false;
    if (this.chambered) { this.stop(); return true; }
    return this.seated;
  }
  private cock(): void { if (!this.chambered && this.stored > 0) { this.stored--; this.chambered = true; this.onCycle(); } }

  update(dt: number): void {
    this.sinceShot += dt;
    if ((this.pulled += dt) > 0.12) this.clicked = false;
    if (this.doing === 'nothing') return;
    this.time += dt;
    if (this.doing === 'fired') { if (this.time >= this.cycle - 0.004) this.doing = 'nothing'; return; }
    const p = this.feeding!;
    if (!this.dropped && p > 0.16) { this.dropped = true; this.onUnload(); }
    if (!this.seated && p > 0.74) {
      this.seated = true;
      while (this.stored < this.numbers.holds && this.takeRound()) this.stored++;
      this.onInsert();
    }
    if (p < 1) return;
    this.cock();
    this.doing = 'nothing';
  }

  protected settle(): void { this.doing = 'nothing'; }
}

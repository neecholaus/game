import { clamp, smoothstep } from '../core/math';
import { Firearm, LEAD, type FirearmNumbers } from './Firearm';

/** When his hand reaches the pocket and when the shell goes home, as shares of loading one. */
export const SHELL = { pouch: 0.36, in: 0.9 };

type Doing = 'nothing' | 'fired' | 'pumping' | 'loading';

/** Anything worked by hand between shots and loaded a round at a time: a pump-action, or a bolt. */
export class Repeater extends Firearm {
  private doing: Doing = 'nothing';
  private time = 0;
  private spent = false;
  private ejected = false;
  private topUp = false;
  private heard = 0;

  /** `wait` is the pause between the shot and working the action. */
  constructor(readonly numbers: FirearmNumbers & { pumpSeconds: number }, private wait = 0.2) { super(numbers); }

  get loading(): boolean { return this.doing === 'loading'; }
  get idle(): boolean { return this.doing === 'nothing'; }

  protected settle(): void { this.doing = 'nothing'; this.topUp = this.spent = this.ejected = false; }

  /** Whatever is in stays in. With none in, the first one goes home and is racked, and no more follow it. */
  breakOff(): boolean {
    if (this.doing !== 'loading' && !(this.topUp && this.doing === 'pumping')) return false;
    if (this.chambered) this.stop(); else this.topUp = false;
    return true;
  }

  /** Pull the trigger. A shell waiting in the tube gets racked first. */
  trigger(): void {
    if (this.doing !== 'nothing') return;
    if (this.chambered) {
      this.chambered = false;
      this.spent = true;
      this.sinceShot = 0;
      this.begin('fired');
      this.onFire();
    } else if (this.stored > 0) this.pump();
    else this.onDry();
  }

  /** Thumb shells in one after another until it is full, they run out, or something interrupts. */
  reload(): void {
    if (this.doing !== 'nothing' || this.full) return;
    this.topUp = true;
    this.onHandling('shift');
    this.next();
  }

  /** Put away or knocked aside: abandon whatever was half done. */
  stop(): void {
    this.topUp = false;
    if (this.doing === 'loading') this.doing = 'nothing';
  }

  update(dt: number): void {
    this.sinceShot += dt;
    if (this.doing === 'nothing') return;
    const { pumpSeconds, loadSeconds } = this.numbers;
    this.time += dt;
    if (this.doing === 'fired' && this.time > this.wait) this.pump();
    else if (this.doing === 'pumping') {
      if (!this.ejected && this.time > pumpSeconds * 0.3) {
        this.ejected = true;
        if (this.spent) { this.spent = false; this.onEject(); }
      }
      if (this.time >= pumpSeconds) {
        if (this.stored > 0) { this.stored--; this.chambered = true; }
        this.doing = 'nothing';
        if (this.topUp) this.next();
      }
    } else if (this.doing === 'loading') {
      if (this.heard === 0 && this.time + LEAD >= SHELL.pouch * loadSeconds) { this.heard = 1; this.onHandling('pouch'); }
      if (this.heard === 1 && this.time + LEAD >= SHELL.in * loadSeconds) { this.heard = 2; this.onHandling('in'); }
      if (this.time < loadSeconds) return;
      this.doing = 'nothing';
      if (this.takeRound()) { this.stored++; this.next(); } else this.topUp = false;
    }
  }

  /** How far back the forend is, 0 to 1. */
  get slide(): number {
    if (this.doing !== 'pumping') return 0;
    const t = this.time / this.numbers.pumpSeconds;
    return smoothstep(0.04, 0.34, t) * (1 - smoothstep(0.46, 0.86, t));
  }
  /** Progress of one shell from the pocket to the tube, or null. */
  get feeding(): number | null { return this.doing === 'loading' ? clamp(this.time / this.numbers.loadSeconds) : null; }

  private next(): void {
    // An empty chamber is filled first, so it is ready at any moment after that.
    if (!this.chambered && this.stored > 0) return this.pump();
    if (this.stored < this.numbers.holds && this.hasMore()) return this.begin('loading');
    this.topUp = false;
  }

  private pump(): void { this.ejected = false; this.begin('pumping'); this.onCycle(); }
  private begin(what: Doing): void { this.doing = what; this.time = this.heard = 0; }
}

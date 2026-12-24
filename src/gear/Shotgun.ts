import { CONFIG } from '../config';
import { clamp, smoothstep } from '../core/math';

type Doing = 'nothing' | 'fired' | 'pumping' | 'loading';

/** The workings of a pump-action: what is in it, and what it is doing. Knows nothing about looks or aim. */
export class Shotgun {
  tube = 0;
  chambered = false;
  onFire: () => void = () => {};
  onDry: () => void = () => {};
  /** The forend is on its way back, and an empty case leaves if there was one. */
  onPump: () => void = () => {};
  onEject: () => void = () => {};
  onInsert: () => void = () => {};
  /** Takes one shell from wherever they are kept. False when there are none. */
  takeShell: () => boolean = () => false;
  private doing: Doing = 'nothing';
  private time = 0;
  private spent = false;
  private ejected = false;
  private topUp = false;
  /** Seconds since the last shot, for recoil. */
  sinceShot = 9;

  get loaded(): number { return this.tube + (this.chambered ? 1 : 0); }
  get full(): boolean { return this.tube >= CONFIG.shotgun.tube && this.chambered; }
  get loading(): boolean { return this.doing === 'loading'; }
  get idle(): boolean { return this.doing === 'nothing'; }

  /** Fresh from the shelf with this many in it. */
  reset(shells: number): void {
    this.chambered = shells > 0;
    this.tube = clamp(shells - 1, 0, CONFIG.shotgun.tube);
    this.doing = 'nothing';
    this.topUp = this.spent = false;
    this.sinceShot = 9;
  }

  save() { return { tube: this.tube, chambered: this.chambered }; }
  load(s: ReturnType<Shotgun['save']>): void { this.reset(0); this.tube = clamp(s.tube, 0, CONFIG.shotgun.tube); this.chambered = s.chambered; }

  /** Pull the trigger. A shell waiting in the tube gets racked first. */
  trigger(): void {
    if (this.doing === 'loading') { this.stop(); return; }
    if (this.doing !== 'nothing') return;
    if (this.chambered) {
      this.chambered = false;
      this.spent = true;
      this.sinceShot = 0;
      this.begin('fired');
      this.onFire();
    } else if (this.tube > 0) this.pump();
    else this.onDry();
  }

  /** Thumb shells in one after another until it is full, they run out, or something interrupts. */
  reload(): void {
    if (this.doing !== 'nothing' || this.full) return;
    this.topUp = true;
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
    const { pumpSeconds, loadSeconds } = CONFIG.shotgun;
    this.time += dt;
    if (this.doing === 'fired' && this.time > 0.2) this.pump();
    else if (this.doing === 'pumping') {
      if (!this.ejected && this.time > pumpSeconds * 0.3) {
        this.ejected = true;
        if (this.spent) { this.spent = false; this.onEject(); }
      }
      if (this.time >= pumpSeconds) {
        if (this.tube > 0) { this.tube--; this.chambered = true; }
        this.doing = 'nothing';
        if (this.topUp) this.next();
      }
    } else if (this.doing === 'loading' && this.time >= loadSeconds) {
      this.doing = 'nothing';
      if (this.takeShell()) { this.tube++; this.onInsert(); this.next(); } else this.topUp = false;
    }
  }

  /** How far back the forend is, 0 to 1. */
  get slide(): number {
    if (this.doing !== 'pumping') return 0;
    const t = this.time / CONFIG.shotgun.pumpSeconds;
    return smoothstep(0.04, 0.34, t) * (1 - smoothstep(0.46, 0.86, t));
  }
  /** Progress of one shell from the pocket to the tube, or null. */
  get feeding(): number | null { return this.doing === 'loading' ? clamp(this.time / CONFIG.shotgun.loadSeconds) : null; }

  private next(): void {
    // An empty chamber is filled first, so it is ready at any moment after that.
    if (!this.chambered && this.tube > 0) return this.pump();
    if (this.tube < CONFIG.shotgun.tube && this.hasMore()) return this.begin('loading');
    this.topUp = false;
  }
  /** Whether there is anything left to load. */
  hasMore: () => boolean = () => false;

  private pump(): void { this.ejected = false; this.begin('pumping'); this.onPump(); }
  private begin(what: Doing): void { this.doing = what; this.time = 0; }
}

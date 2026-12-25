import { CONFIG } from '../config';
import { clamp } from '../core/math';

/** What he has left for running, dodging and swinging. It comes back standing still, and slower on the move. */
export class Stamina {
  /** 0 to 1. */
  level = 1;
  /** Ran himself out, and cannot run again until some of it is back. */
  winded = false;
  onWinded: () => void = () => {};
  private wait = 0;

  /** Spend some on one hard thing. False if he has too little left for it. */
  spend(amount: number, must = false): boolean {
    if (!CONFIG.stamina.enabled) return true;
    if (must && this.level < amount * 0.6) return false;
    this.take(amount);
    return true;
  }

  /** `effort` is how hard he is running, 0 to 1; `moving` whether he is going anywhere; `slowed` how cold or hurt he is. */
  update(effort: number, moving: boolean, slowed: number, dt: number): void {
    const c = CONFIG.stamina;
    if (!c.enabled) { this.level = 1; this.winded = false; return; }
    if (effort > 0) return this.take((effort * dt * (1 + slowed * c.weakCosts)) / c.runSeconds);
    if ((this.wait -= dt) > 0) return;
    this.level = clamp(this.level + (dt * (1 - slowed * 0.4)) / (moving ? c.walkSeconds : c.restSeconds));
    if (this.level >= c.runsAgain) this.winded = false;
  }

  refill(): void { this.level = 1; this.winded = false; }

  private take(amount: number): void {
    this.level = clamp(this.level - amount);
    this.wait = CONFIG.stamina.waits;
    if (this.level <= 0 && !this.winded) { this.winded = true; this.onWinded(); }
  }
}

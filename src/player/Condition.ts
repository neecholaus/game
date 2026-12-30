import { CONFIG } from '../config';
import { clamp, smoothstep } from '../core/math';
import { num } from '../game/Save';

/**
 * Anyone's health. Wounds stay: rest only brings back what is left of the quarter it stands in.
 * Bad ones bleed until they are bound.
 */
export class Condition {
  health = 1;
  bleeding = false;
  /** Called with what is left after a wound, and how much it took. */
  onHurt: (health: number, amount: number) => void = () => {};
  onBleed: () => void = () => {};
  onCollapse: (cause: string) => void = () => {};
  private rest = 0;
  /** As far as rest can take it. */
  private reach = 1;

  get down(): boolean { return this.health <= 0; }
  /** How much it shows, 0 to 1. */
  get frail(): number { return smoothstep(0.8, 0.15, this.health); }

  /** `cause` is the sentence shown if this is what finishes him. */
  hurt(amount: number, cause: string): void {
    if (this.down) return;
    this.rest = CONFIG.health.restSeconds;
    if (!this.bleeding && amount >= CONFIG.health.bleedFrom && Math.random() < CONFIG.health.bleedChance) { this.bleeding = true; this.onBleed(); }
    this.lose(amount);
    this.onHurt(this.health, amount);
    if (this.down) this.onCollapse(cause);
  }

  /** Something slow, with nothing to flinch at. */
  drain(amount: number, cause: string): void {
    if (this.down) return;
    this.rest = CONFIG.health.restSeconds;
    this.lose(amount);
    if (this.down) this.onCollapse(cause);
  }

  /** `ease` is how well he can rest here, 0 to 1. */
  update(ease: number, dt: number): void {
    if (this.down) return;
    if (this.bleeding) return this.drain(dt / CONFIG.health.bleedOutSeconds, 'You bled out.');
    this.rest -= dt;
    if (this.rest > 0 || ease <= 0) return;
    this.health = Math.min(Math.max(this.health, this.reach), this.health + (dt / CONFIG.health.healSeconds) * ease);
  }

  bind(): void { this.bleeding = false; }
  /** Proper treatment, which rest cannot match. */
  mend(amount: number): void { this.bind(); this.health = clamp(this.health + amount); this.setReach(); }

  /** What sleep gives back. It does not open the next quarter to ordinary rest, as treatment does. */
  knit(amount: number): void { this.health = clamp(this.health + amount); this.reach = Math.max(this.reach, this.health); }

  restore(health = 1): void { this.health = health; this.rest = 0; this.bleeding = false; this.setReach(); }
  save() { return { health: this.health, bleeding: this.bleeding, reach: this.reach }; }
  load(s: ReturnType<Condition['save']>): void { this.restore(num(s.health)); this.reach = num(s.reach); this.bleeding = s.bleeding === true; }

  private lose(amount: number): void { this.health = Math.max(0, this.health - amount); this.setReach(); }
  private setReach(): void { this.reach = Math.ceil(this.health * 4 - 1e-6) / 4; }
}

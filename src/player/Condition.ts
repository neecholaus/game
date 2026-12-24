import { CONFIG } from '../config';
import { clamp } from '../core/math';

/** The player's health. It comes back slowly, and faster beside a fire. */
export class Condition {
  health = 1;
  /** Called with what is left after a wound. */
  onHurt: (health: number) => void = () => {};
  onCollapse: () => void = () => {};
  private rest = 0;

  get down(): boolean { return this.health <= 0; }

  hurt(amount: number): void {
    if (this.down) return;
    this.health = Math.max(0, this.health - amount);
    this.rest = CONFIG.health.restSeconds;
    this.onHurt(this.health);
    if (this.down) this.onCollapse();
  }

  update(warmth: number, dt: number): void {
    if (this.down) return;
    this.rest -= dt;
    if (this.rest > 0) return;
    const { healSeconds, fireHealing } = CONFIG.health;
    this.health = clamp(this.health + (dt / healSeconds) * (1 + (fireHealing - 1) * warmth));
  }

  restore(health = 1): void { this.health = health; this.rest = 0; }
}

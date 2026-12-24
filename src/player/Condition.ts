import { CONFIG } from '../config';
import { clamp } from '../core/math';
import { num } from '../game/Save';

/** The player's health. It comes back slowly, and faster beside a fire. */
export class Condition {
  health = 1;
  /** Called with what is left after a wound. */
  onHurt: (health: number) => void = () => {};
  onCollapse: (cause: string) => void = () => {};
  private rest = 0;

  get down(): boolean { return this.health <= 0; }

  /** `cause` ends the sentence "You ..." if this is what finishes him. */
  hurt(amount: number, cause: string): void {
    if (this.down) return;
    this.health = Math.max(0, this.health - amount);
    this.rest = CONFIG.health.restSeconds;
    this.onHurt(this.health);
    if (this.down) this.onCollapse(cause);
  }

  update(warmth: number, dt: number): void {
    if (this.down) return;
    this.rest -= dt;
    if (this.rest > 0) return;
    const { healSeconds, fireHealing } = CONFIG.health;
    this.health = clamp(this.health + (dt / healSeconds) * (1 + (fireHealing - 1) * warmth));
  }

  restore(health = 1): void { this.health = health; this.rest = 0; }
  save() { return { health: this.health }; }
  load(s: ReturnType<Condition['save']>): void { this.restore(num(s.health)); }
}

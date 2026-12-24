import { CONFIG } from '../config';
import { num } from '../game/Save';

/** A meal: a little warmth at once, then faster healing and slower cooling for a while. Going without does no harm. */
export class Food {
  /** Seconds of good left in the last meal. */
  left = 0;
  get fed(): boolean { return this.left > 0; }
  eat(): void { this.left = CONFIG.food.lasts; }
  update(dt: number): void { this.left = Math.max(0, this.left - dt); }
  save(): number { return this.left; }
  load(left: number): void { this.left = num(left); }
}

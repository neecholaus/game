import { CONFIG } from '../config';
import { num } from './Save';

/** The first evening: something finds its way to the door, once he has had time to look about. */
export class Opening {
  /** Send one of the dead to the door. Returns false if now is no good, and it will ask again. */
  visitor: () => boolean = () => false;
  private time = 0;
  private done = false;

  reset(): void { this.time = 0; this.done = false; }
  update(dt: number): void {
    if (this.done || (this.time += dt) < CONFIG.opening.visitorAt) return;
    this.done = this.visitor();
    if (!this.done) this.time -= 10;
  }
  save() { return { time: this.time, done: this.done }; }
  load(s: ReturnType<Opening['save']>): void { this.time = num(s.time); this.done = s.done === true; }
}

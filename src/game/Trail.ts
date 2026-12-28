import { Vector3 } from 'three';
import type { WorldGen } from '../world/WorldGen';
import { num } from './Save';

const MOST = 1600; // places kept; past that every other one is let go

/** The way he went, from where he landed to the lab, for looking back on. */
export class Trail {
  private spots: number[] = [];
  private step = 4;

  /** From here on. */
  begin(at: { x: number; z: number }): void { this.spots = [at.x, at.z]; this.step = 4; }

  add(x: number, z: number, last = false): void {
    const s = this.spots, n = s.length;
    if (n && !last && Math.hypot(x - s[n - 2], z - s[n - 1]) < this.step) return;
    s.push(Math.round(x * 10) / 10, Math.round(z * 10) / 10);
    if (s.length <= MOST * 2) return;
    this.spots = s.filter((_, i) => i % 4 < 2);
    this.step *= 2;
  }

  /** On the ground all the way, with the small wavers taken out. */
  route(gen: WorldGen): Vector3[] {
    const s = this.spots, n = s.length / 2;
    return Array.from({ length: n }, (_, i) => {
      let x = 0, z = 0;
      const reach = Math.min(2, i, n - 1 - i);
      for (let k = i - reach; k <= i + reach; k++) { x += s[k * 2]; z += s[k * 2 + 1]; }
      x /= reach * 2 + 1; z /= reach * 2 + 1;
      const g = gen.sample(x, z);
      return new Vector3(x, Math.max(g.height, g.height + g.waterDepth) + 1.2, z);
    });
  }

  save() { return { spots: this.spots, step: this.step }; }
  /** Null from a run kept before there was any such thing. */
  load(s: ReturnType<Trail['save']> | null): void { this.spots = s ? s.spots.map(num) : []; this.step = s ? num(s.step) : 4; }
}

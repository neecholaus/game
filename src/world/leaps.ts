import { CONFIG } from '../config';
import { clamp, smoothstep } from '../core/math';
import { createRng } from '../core/random';
import type { WorldGen } from './WorldGen';

/** A drift the wind has built up to a lip: a long way up, then nothing. Good for a snowmobile. */
export interface Leap { x: number; z: number; heading: number; high: number; long: number; wide: number; /** Metres past the lip that have to be clear, and whether it is there to cross a gully. */ clear: number; over: boolean }
const CELL = 64;

/** Snow drifts to jump from. They stand in open country, face an empty run-out, and some look across a gully. */
export class Leaps {
  readonly list: Leap[] = [];
  private cells = new Map<string, Leap[]>();

  constructor(private gen: WorldGen) {
    const c = CONFIG.leaps;
    if (!c.enabled) return;
    const rng = createRng(gen.seed ^ 0x4d1f);
    // Across the gullies first, since there are only so many places for those.
    gen.crags?.cross((place) => (rng() < 0.5 ? [0, Math.PI] : [Math.PI, 0]).some((turn) => {
      const heading = place.heading + turn, back = place.half + 1.1, l = { x: place.x - Math.sin(heading) * back, z: place.z - Math.cos(heading) * back, heading, high: c.overHigh, long: c.overLong, wide: 2.6, clear: back + place.half + 14, over: true };
      if (this.fits(l)) this.add(l);
      return this.list[this.list.length - 1] === l;
    }));
    const n = Math.floor((gen.half * 0.9) / c.every);
    for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
      if (rng() > c.often) continue;
      for (let tries = 0; tries < 14; tries++) {
        const x = (i + rng()) * c.every, z = (j + rng()) * c.every, high = c.high[0] + rng() * (c.high[1] - c.high[0]), any = rng() * Math.PI * 2, spread = (rng() - 0.5) * 1.4;
        if (gen.clump(x, z) > 0.55) continue;
        // Mostly down the slope, where the going is fast and the landing soft.
        const h = (dx: number, dz: number) => gen.sample(x + dx, z + dz).height, gx = h(9, 0) - h(-9, 0), gz = h(0, 9) - h(0, -9);
        const l = { x, z, heading: Math.hypot(gx, gz) > 1 ? Math.atan2(-gx, -gz) + spread : any, high, long: high * 6.2, wide: 2.4 + rng() * 1.6, clear: 20, over: false };
        if (this.fits(l)) { this.add(l); break; }
      }
    }
  }

  private add(l: Leap): void {
    this.list.push(l);
    const reach = l.long + 6;
    for (let j = Math.floor((l.z - reach) / CELL); j <= Math.floor((l.z + reach) / CELL); j++) for (let i = Math.floor((l.x - reach) / CELL); i <= Math.floor((l.x + reach) / CELL); i++) {
      const key = `${i},${j}`, there = this.cells.get(key);
      if (there) there.push(l); else this.cells.set(key, [l]);
    }
  }

  /** A run up, a landing, and nothing of anyone's in the way of either. */
  private fits(l: Leap): boolean {
    const { gen } = this, sin = Math.sin(l.heading), cos = Math.cos(l.heading), lip = gen.sample(l.x, l.z).height;
    if (this.list.some((o) => Math.hypot(o.x - l.x, o.z - l.z) < 60)) return false;
    let last: number | null = null;
    for (let u = -CONFIG.leaps.runUp; u <= l.clear; u += 3) {
      const inGap = l.over && u > -0.5 && u < l.clear - 13;
      if (inGap) { last = null; continue; }
      for (const v of [-2.2, 2.2]) {
        const x = l.x + sin * u + cos * v, z = l.z + cos * u - sin * v;
        if (Math.abs(x) > gen.half * 0.94 || Math.abs(z) > gen.half * 0.94 || gen.isTaken(x, z, true) || gen.road?.near(x, z, 14) || gen.track?.near(x, z, 9) || gen.crags?.stony(x, z, 1.4)) return false;
        if (gen.crags?.face(x, z, 1.2)) return false;
        const s = gen.sample(x, z);
        if ((s.waterDepth > 0 && s.ice === 0) || (u > -l.long && u < 3 && (s.ice > 0 || s.iceBlend > 0 || s.shore > 0.3))) return false;
        if (v > 0) {
          if (last !== null && Math.abs(s.height - last) / 3 > (u < 0 ? (l.over ? 0.34 : 0.24) : 0.5)) return false;
          // Never up into a hillside, nor off the end of the world.
          if (u > 3 && (s.height > lip + (l.over ? 1 : 0.4) || s.height < lip - (l.over ? 3 : 5))) return false;
          last = s.height;
        }
      }
    }
    return true;
  }

  private at(x: number, z: number): readonly Leap[] { return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? NONE; }
  /** Metres to add to the land here. */
  raise(x: number, z: number): number {
    let most = 0;
    for (const l of this.at(x, z)) {
      const dx = x - l.x, dz = z - l.z, sin = Math.sin(l.heading), cos = Math.cos(l.heading), v = Math.abs(dx * cos - dz * sin), u = dx * sin + dz * cos + 0.05 * v * v;
      if (u < -l.long || u > 2 || v > l.wide + 3.4) continue;
      // Steeper all the way to the lip, with horns trailing back at either side, as drifts have.
      most = Math.max(most, l.high * clamp((u + l.long) / l.long) ** 1.75 * (1 - smoothstep(0, l.over ? 1.2 : 1.7, u)) * (1 - smoothstep(l.wide, l.wide + 3.2, v)));
    }
    return most;
  }

  /** Whether the way up to one, or down from it, runs through here. */
  clears(x: number, z: number, tall: boolean): boolean {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const l of this.at(x + i * 24, z + j * 24)) {
      const dx = x - l.x, dz = z - l.z, sin = Math.sin(l.heading), cos = Math.cos(l.heading), u = dx * sin + dz * cos, v = Math.abs(dx * cos - dz * sin);
      if (tall ? u > -l.long - 14 && u < l.clear + 2 && v < l.wide + 0.9 : u > -l.long && u < 2 && v < l.wide + 1) return true;
    }
    return false;
  }
}
const NONE: readonly Leap[] = [];

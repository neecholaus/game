import { createRng } from '../core/random';
import { Footprints } from '../render/Footprints';
import type { World } from '../world/World';
import { num } from './Save';

interface Way { x: number; z: number; bearing: number; age: number }
/** Length of each one's print, how far apart their steps are, and where in the group they walk. */
const WALKERS = [
  { size: 0.4, stride: 0.74, side: -1.1, behind: 0 }, { size: 0.41, stride: 0.78, side: 1.2, behind: 1.6 }, // whoever came
  { size: 0.33, stride: 0.6, side: 0.1, behind: 0.8 }, { size: 0.25, stride: 0.46, side: -0.45, behind: 1.4 }, { size: 0.21, stride: 0.4, side: 0.55, behind: 1.5 },
];
const LONG = 62;

/** Tracks of a group led away from a door. They start clear, scatter a little, and the snow fills them in. */
export class Trail {
  readonly prints = new Footprints(720);
  private way: Way | null = null;

  /** `from` is where they stepped out, and `bearing` the way they went. */
  lay(world: World, from: { x: number; z: number }, bearing: number, age = 0): void {
    this.prints.clear();
    this.way = { ...from, bearing, age };
    const rng = createRng(world.gen.seed ^ 0x7a11), sin = Math.sin(bearing), cos = Math.cos(bearing), ground = (x: number, z: number) => world.heightAt(x, z);
    for (const w of WALKERS) {
      for (let d = w.behind, foot = 1; d < LONG; d += w.stride * (0.92 + rng() * 0.16), foot = -foot) {
        // Together through the door, then spread out, all drifting the same way.
        const out = Math.min(1, d / 5), sway = Math.sin(d * 0.09) * 1.6 + Math.sin(d * 0.31 + w.side) * 0.18, side = (w.side + sway) * out + foot * w.size * 0.24;
        const x = from.x + sin * d + cos * side, z = from.z + cos * d - sin * side;
        if (world.shelters.at(x, z) || world.siteAt(x, z).snowDepth < 0.07 || world.propsNear(x, z, 1.5).some((p) => p.radius > 0 && Math.hypot(p.x - x, p.z - z) < p.radius + 0.1)) continue;
        this.prints.add(x, z, bearing + Math.cos(d * 0.09) * 0.14 * out + foot * 0.08 + (rng() - 0.5) * 0.12, w.size, ground, age);
      }
    }
  }

  update(snow: number, dt: number): void { const fell = this.prints.update(snow, dt); if (this.way) this.way.age += fell; }
  clear(): void { this.prints.clear(); this.way = null; }

  save(): Way | null { return this.way && { ...this.way }; }
  load(s: Way | null, world: World): void { if (s) this.lay(world, { x: num(s.x), z: num(s.z) }, num(s.bearing), num(s.age)); else this.clear(); }
}

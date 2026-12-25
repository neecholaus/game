import { CONFIG } from '../config';
import { noiseAt } from '../core/noise';
import { Footprints } from '../render/Footprints';
import type { World } from '../world/World';
import { num } from './Save';

/** What happens between the car and the cabin: who gets up on the road and when, and the old prints that lead north. */
export class Outset {
  readonly prints = new Footprints(760);
  private time = 0;
  private woken = 0;
  private howled = false;
  private fled = false;
  private age = 0;
  /** Get one of those lying on the road onto its feet. False if there are none left. */
  wake: (n: number) => boolean = () => false;
  onHowl: (from: { x: number; z: number }) => void = () => {};
  /** The machine has caught, and everything behind him has heard it. */
  onGetaway: (behind: { x: number; z: number }) => void = () => {};

  enter(world: World): void { this.time = this.woken = this.age = 0; this.howled = this.fled = false; this.lay(world); }

  /** Two sets of prints from days ago, a grown one and a small one, that the snow has all but taken. And the rider's, going one way. */
  private lay(world: World): void {
    const { track } = world.gen, ground = (x: number, z: number) => world.gen.sample(x, z).height;
    this.prints.clear();
    const press = (x: number, z: number, heading: number, size: number, age: number) => { const s = world.gen.sample(x, z); if (s.ice > 0 || s.road > 0.3 || s.bare > 0.3) return; this.prints.add(x, z, heading, size, ground, age); };
    const old = CONFIG.senses.trackLasts;
    for (const [stride, size, side] of [[0.7, 0.35, -0.45], [0.46, 0.23, 0.4]] as const) {
      for (let d = 3, foot = 1; d < track.length - 4; d += stride, foot = -foot) {
        // Only here and there, in the lee of things.
        const shown = noiseAt(world.gen.seed, d / 19);
        if (shown < 0.52) continue;
        const p = track.at(d), off = side + Math.sin(d * 0.21) * 0.3 + foot * size * 0.26;
        press(p.x + Math.cos(p.heading) * off, p.z - Math.sin(p.heading) * off, p.heading + foot * 0.09, size, this.age + old * (0.72 - 0.42 * Math.min(1, (shown - 0.52) * 5)));
      }
    }
    const { rider: r } = track, sin = Math.sin(r.bearing), cos = Math.cos(r.bearing);
    for (let d = 1.2, foot = 1; d < r.far - 0.8; d += 0.62 - d * 0.009, foot = -foot) { const off = foot * 0.1 + Math.sin(d * 0.5) * d * 0.03; press(r.x + sin * d + cos * off, r.z + cos * d - sin * off, r.bearing + foot * 0.08 + Math.sin(d * 0.5) * 0.2, 0.37, this.age + old * 0.2); }
  }

  /** `out` is how far he has come along the track, or null while he is on the road. */
  update(world: World, out: number | null, arrived: boolean, riding: boolean, snow: number, dt: number): void {
    this.age += this.prints.update(snow, dt);
    if (arrived) return;
    this.time += dt;
    const { stirAt, stirEvery } = CONFIG.road;
    if (this.woken < CONFIG.road.lying && this.time > stirAt + this.woken * stirEvery) { this.wake(this.woken); this.woken++; }
    const { track } = world.gen;
    if (!this.howled && track.wolves !== null && out !== null && out > track.wolves) { this.howled = true; const p = track.at(out + 60); this.onHowl({ x: p.x + Math.cos(p.heading) * 90, z: p.z - Math.sin(p.heading) * 90 }); }
    if (!this.fled && riding && out !== null) { this.fled = true; this.onGetaway(track.at(Math.max(0, out - 55))); }
  }
  save() { return { time: this.time, woken: this.woken, howled: this.howled, fled: this.fled, age: this.age }; }
  load(s: ReturnType<Outset['save']> | null, world: World): void {
    if (!s) { this.prints.clear(); this.woken = 99; this.howled = this.fled = true; return; }
    this.time = num(s.time); this.woken = num(s.woken); this.howled = s.howled === true; this.fled = s.fled === true; this.age = num(s.age);
    this.lay(world);
  }
}

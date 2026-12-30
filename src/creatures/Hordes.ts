import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, wrapAngle } from '../core/math';
import type { Parts } from '../game/parts';
import { num } from '../game/Save';
import type { Zombie } from './Zombies';

interface Spot { x: number; z: number }
interface Horde {
  id: number; x: number; z: number; heading: number;
  /** Where it is wandering to, and seconds it stands about first. */
  to: Spot; rests: number;
  /** Where each of them walks, ahead or behind and to the side, and which are dead. */
  spread: Spot[]; gone: Set<number>; near: Map<number, Zombie>;
  murmur: number;
}

/**
 * Knots of a dozen or so wandering the country round him, mostly somewhere across the way he is going. Each is only a
 * place on the map until he is near. They know nothing of him: he can go round, creep past, draw them off, or fight.
 */
export class Hordes {
  readonly list: Horde[] = [];
  /** The first time he comes on one. */
  onMeet: () => void = () => {};
  private next = 0;
  private until = 0;
  private met = false;
  private eye = new Vector3(); private at = new Vector3();

  /** `goal` is where he is going, if anywhere, and `spared` says where they keep away from. */
  constructor(private g: Parts, private goal: () => Spot | null) {}
  enter(): void { this.list.length = 0; this.next = 0; this.met = false; this.until = CONFIG.hordes.first; }

  /** Put one down out of sight, across his way if there is one. */
  gather(far?: number): Horde | null {
    const { g } = this, c = CONFIG.hordes, p = g.player.position, goal = this.goal(), way = goal ? Math.atan2(goal.x - p.x, goal.z - p.z) : null;
    for (let i = 0; i < 40; i++) {
      const a = way !== null && Math.random() < c.ahead ? way + (Math.random() - 0.5) * 1.5 : Math.random() * 6.283, d = far ?? lerp(c.from[0], c.from[1], Math.random());
      const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
      if (!this.open(x, z) || this.list.some((h) => Math.hypot(h.x - x, h.z - z) < c.apart) || (goal && Math.hypot(goal.x - x, goal.z - z) < c.clearOfGoal)) continue;
      const size = Math.round(lerp(c.size[0], c.size[1], Math.random()));
      const h: Horde = { id: this.next++, x, z, heading: Math.random() * 6.283, to: { x, z }, rests: Math.random() * 6, spread: this.lay(size), gone: new Set(), near: new Map(), murmur: 0 };
      this.wander(h);
      this.list.push(h);
      return h;
    }
    return null;
  }
  /** Loosely together, nobody in step with anyone. */
  private lay(size: number): Spot[] { return Array.from({ length: size }, (_, i) => { const a = i * 2.4 + Math.random(), r = 1.2 + Math.sqrt(i) * 1.75 * (0.8 + Math.random() * 0.5); return { x: Math.cos(a) * r, z: Math.sin(a) * r * 1.35 }; }); }
  private open(x: number, z: number): boolean {
    const { world } = this.g, s = world.gen.sample(x, z), half = CONFIG.world.size / 2 - 60;
    return Math.abs(x) < half && Math.abs(z) < half && s.waterDepth <= 0 && !world.gen.crags?.near(x, z, 4) && !world.shelters.near(x, z, 16);
  }
  /** On to somewhere else, more often than not across the way he is going. */
  private wander(h: Horde): void {
    const c = CONFIG.hordes, p = this.g.player.position;
    for (let i = 0; i < 12; i++) {
      const across = Math.atan2(p.x - h.x, p.z - h.z) + (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random() * 1.3), a = i < 8 ? across : Math.random() * 6.283, d = lerp(c.strolls[0], c.strolls[1], Math.random()), x = h.x + Math.sin(a) * d, z = h.z + Math.cos(a) * d;
      if (this.open(x, z)) { h.to = { x, z }; return; }
    }
    h.to = { x: h.x, z: h.z };
  }

  update(dt: number): void {
    const c = CONFIG.hordes, { g } = this, p = g.player.position;
    if (!c.enabled) return;
    // Lost behind him, or nearly all dead: another turns up somewhere else, in time.
    for (let i = this.list.length - 1; i >= 0; i--) {
      const h = this.list[i], left = h.spread.length - h.gone.size, d = Math.hypot(h.x - p.x, h.z - p.z);
      if (d > c.forgets || (left <= 2 && ![...h.near.values()].some((z) => z.alive && z.mood !== 'idle'))) { this.list.splice(i, 1); this.until = Math.max(this.until, c.every); }
    }
    if ((this.until -= dt) <= 0) { this.until = this.list.length < c.count ? c.settles : 2; if (this.list.length < c.count) this.gather(); }
    for (const h of this.list) this.lead(h, dt);
  }

  private lead(h: Horde, dt: number): void {
    const c = CONFIG.hordes, { g } = this, p = g.player.position, far = Math.hypot(h.to.x - h.x, h.to.z - h.z);
    const real: Zombie[] = [];
    let after = 0;
    for (const [i, z] of h.near) {
      if (!z.alive) { h.gone.add(i); h.near.delete(i); }
      else if (!g.zombies.list.includes(z)) h.near.delete(i);
      else { real.push(z); if (z.mood !== 'idle') after++; }
    }
    // Those that are after something take the place on the map along with them.
    if (real.length && after > real.length / 2) {
      h.x = real.reduce((n, z) => n + z.position.x, 0) / real.length; h.z = real.reduce((n, z) => n + z.position.z, 0) / real.length;
      h.to = { x: h.x, z: h.z }; h.rests = 5;
    } else if (h.rests > 0) h.rests -= dt;
    else if (far < 3) { h.rests = lerp(c.stands[0], c.stands[1], Math.random()); this.wander(h); }
    else {
      h.heading = wrapAngle(h.heading + clamp(wrapAngle(Math.atan2(h.to.x - h.x, h.to.z - h.z) - h.heading), -dt * 0.4, dt * 0.4));
      const lag = real.length ? real.reduce((n, z) => n + Math.hypot(z.position.x - h.x, z.position.z - h.z), 0) / real.length : 0, step = lag > 14 ? 0 : CONFIG.zombies.walk * c.pace * dt;
      const x = h.x + Math.sin(h.heading) * step, z = h.z + Math.cos(h.heading) * step;
      if (this.open(x, z) || !this.open(h.x, h.z)) { h.x = x; h.z = z; } else this.wander(h);
    }
    const d = Math.hypot(h.x - p.x, h.z - p.z);
    this.sounds(h, d, dt);
    if (d > CONFIG.zombies.appear + 30) { h.near.clear(); return; }
    // Pointed out the first time enough of them are in plain sight.
    if (!this.met && d < c.noticed && real.length > 3 && !after) {
      this.eye.copy(p).setY(p.y + 1.5);
      const plain = real.filter((z) => g.zombies.inView(z.position.x, z.position.z) && g.senses.clear(this.eye, this.at.copy(z.position).setY(z.position.y + 1.4)) > 0.6).length;
      if (plain >= 3) { this.met = true; this.onMeet(); }
    }
    const sin = Math.sin(h.heading), cos = Math.cos(h.heading);
    h.spread.forEach((s, i) => {
      if (h.gone.has(i)) return;
      const x = h.x + cos * s.x + sin * s.z, z = h.z - sin * s.x + cos * s.z, known = h.near.get(i) ?? g.zombies.list.find((o) => o.key === `+horde${h.id}.${i}`);
      if (known) {
        h.near.set(i, known);
        if (!known.alive || known.mood !== 'idle') return;
        // Up and about whatever the weather, and drifting along with the rest rather than marching.
        known.roused = Math.max(known.roused, 8);
        if (Math.hypot(x - known.position.x, z - known.position.z) > 3.5 || h.rests <= 0) known.goal = { x: x + sin * 2.5, z: z + cos * 2.5 };
        else known.post.set(x, 0, z);
        return;
      }
      const off = Math.hypot(x - p.x, z - p.z);
      if (off > CONFIG.zombies.appear || off < 34 || (off < CONFIG.zombies.appear - 16 && g.zombies.inView(x, z)) || g.zombies.list.length >= CONFIG.zombies.most + 4 || !this.open(x, z)) return;
      h.near.set(i, g.zombies.join(`+horde${h.id}.${i}`, { x, z }, h.heading, h.id * 17 + i));
    });
  }
  /** Muttering and shuffling, so that he hears them before he walks into them. */
  private sounds(h: Horde, d: number, dt: number): void {
    const c = CONFIG.hordes;
    if (d > c.heardFrom || (h.murmur -= dt) > 0) return;
    h.murmur = (0.8 + Math.random() * 1.6) * (0.6 + d / c.heardFrom);
    this.g.playAt(Math.random() < 0.6 ? 'groan' : Math.random() < 0.5 ? 'thump' : 'rasp', { x: h.x + (Math.random() - 0.5) * 10, z: h.z + (Math.random() - 0.5) * 10 }, 0.5 + Math.random() * 0.35, 26);
  }

  save() { return { until: this.until, next: this.next, met: this.met, list: this.list.map(({ id, x, z, heading, to, spread, gone }) => ({ id, x, z, heading, to, spread, gone: [...gone] })) }; }
  load(s: ReturnType<Hordes['save']> | null): void {
    this.list.length = 0;
    if (!s) return;
    this.until = num(s.until); this.next = num(s.next); this.met = s.met === true;
    for (const h of s.list ?? []) this.list.push({ id: num(h.id), x: num(h.x), z: num(h.z), heading: num(h.heading), to: { x: num(h.to?.x), z: num(h.to?.z) }, rests: 0, spread: (h.spread ?? []).map((o) => ({ x: num(o.x), z: num(o.z) })), gone: new Set((h.gone ?? []).map(Number)), near: new Map(), murmur: 0 });
  }
}

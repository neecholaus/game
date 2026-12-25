import { CONFIG } from '../config';
import { clamp, wrapAngle } from '../core/math';
import { createRng } from '../core/random';
import type { Parts } from '../game/parts';
import { num } from '../game/Save';
import type { Zombie } from './Zombies';

interface Spot { x: number; z: number }

/**
 * Thirty or so of the dead on the move together, along a line that passes close by the cabin. Far off it is only a
 * place on the map that creeps along and can be heard; near him its members are real. A loud noise turns the whole of it.
 */
export class Herd {
  x = 0; z = 0; heading = 0;
  /** Crossing now, or seconds until the next. */
  walking = false;
  until = 0;
  private gone = new Set<number>();
  private near = new Map<number, Zombie>();
  private spread: { back: number; side: number }[] = [];
  private to: Spot = { x: 0, z: 0 };
  /** Where a noise has turned it, and for how much longer. */
  private bait: Spot | null = null;
  private drawn = 0;
  private times = 0;
  private murmur = 0;
  private seed = 0;
  private listening = false;

  constructor(private g: Parts) {}
  enter(): void {
    const { g } = this;
    this.seed = g.world.gen.seed; this.walking = false; this.times = 0; this.until = CONFIG.herd.first; this.gone.clear(); this.near.clear(); this.bait = null;
    if (!this.listening) { this.listening = true; g.senses.listen((n) => { if (this.walking && n.reach > CONFIG.herd.turnedBy && Math.hypot(n.x - this.x, n.z - this.z) < n.reach) { this.bait = { x: n.x, z: n.z }; this.drawn = CONFIG.herd.drawnFor; } }); }
  }
  get left(): number { return CONFIG.herd.size - this.gone.size; }

  /** Set off now, from `off` metres away. */
  begin(off: number = CONFIG.herd.from): void {
    const rng = createRng(this.seed ^ (0x4e2d + this.times * 97)), home = this.g.world.shelters.list[0]?.plan ?? this.g.world.gen.findSpawn(), c = CONFIG.herd;
    this.times++; this.walking = true; this.gone.clear(); this.near.clear(); this.bait = null;
    this.heading = rng() * Math.PI * 2;
    const by = (c.passes[0] + rng() * (c.passes[1] - c.passes[0])) * (rng() < 0.5 ? 1 : -1), sin = Math.sin(this.heading), cos = Math.cos(this.heading), px = home.x + cos * by, pz = home.z - sin * by;
    this.x = px - sin * off; this.z = pz - cos * off;
    this.to = { x: px + sin * c.from, z: pz + cos * c.from };
    this.lay();
  }
  /** A long loose column. */
  private lay(): void { const rng = createRng(this.seed ^ 0x77); this.spread = Array.from({ length: CONFIG.herd.size }, (_, i) => ({ back: i * 1.25 + rng() * 2, side: (rng() + rng() - 1) * 9 })); }
  private place(i: number): Spot { const s = this.spread[i], sin = Math.sin(this.heading), cos = Math.cos(this.heading); return { x: this.x - sin * s.back + cos * s.side, z: this.z - cos * s.back - sin * s.side }; }

  update(dt: number): void {
    const { g } = this, c = CONFIG.herd, p = g.player.position;
    if (!c.enabled) return;
    if (!this.walking) { if ((this.until -= dt) <= 0) this.begin(); return; }
    this.drawn -= dt;
    if (this.drawn <= 0) this.bait = null;
    const aim = this.bait ?? this.to, far = Math.hypot(aim.x - this.x, aim.z - this.z);
    if (far < 8) { if (this.bait) this.drawn = Math.min(this.drawn, 12); else { this.walking = false; this.until = c.every; return; } }
    else {
      this.heading = wrapAngle(this.heading + clamp(wrapAngle(Math.atan2(aim.x - this.x, aim.z - this.z) - this.heading), -dt * 0.25, dt * 0.25));
      // The head of it never leaves the rest behind.
      const real = [...this.near.values()].filter((z) => z.alive && z.mood === 'idle'), lag = real.length ? real.reduce((n, z) => n + Math.hypot(z.position.x - this.x, z.position.z - this.z), 0) / real.length : 0;
      const step = lag > 34 ? 0 : CONFIG.zombies.walk * c.pace * dt;
      this.x += Math.sin(this.heading) * step; this.z += Math.cos(this.heading) * step;
    }
    const d = Math.hypot(this.x - p.x, this.z - p.z);
    this.sounds(d, dt);
    if (d > CONFIG.zombies.appear + 60) { this.near.clear(); return; }
    for (let i = 0; i < c.size; i++) {
      if (this.gone.has(i)) continue;
      const key = `+herd${i}`, z = this.near.get(i) ?? g.zombies.list.find((o) => o.key === key), at = this.place(i);
      if (z && !z.alive) { this.gone.add(i); this.near.delete(i); continue; }
      if (z && g.zombies.list.includes(z)) {
        this.near.set(i, z);
        if (z.mood !== 'idle') continue;
        z.roused = Math.max(z.roused, 8);
        z.goal = { x: at.x + Math.sin(this.heading) * 5, z: at.z + Math.cos(this.heading) * 5 };
        continue;
      }
      const off = Math.hypot(at.x - p.x, at.z - p.z);
      if (off > CONFIG.zombies.appear || off < 30 || (off < CONFIG.zombies.appear - 16 && g.zombies.inView(at.x, at.z)) || g.zombies.list.length >= CONFIG.zombies.most + 4) continue;
      this.near.set(i, g.zombies.join(key, at, this.heading, i));
    }
  }
  /** Heard long before it is seen: a low muttering, and the snow going under a great many feet. */
  private sounds(d: number, dt: number): void {
    const c = CONFIG.herd;
    if (d > c.heardFrom || (this.murmur -= dt) > 0) return;
    this.murmur = (0.35 + Math.random() * 0.8) * (0.6 + d / c.heardFrom);
    const at = this.place(Math.floor(Math.random() * c.size));
    this.g.playAt(Math.random() < 0.55 ? 'groan' : Math.random() < 0.6 ? 'thump' : 'rasp', at, 0.55 + Math.random() * 0.4, 34);
  }
  save() { return { x: this.x, z: this.z, heading: this.heading, walking: this.walking, until: this.until, times: this.times, to: this.to, gone: [...this.gone] }; }
  load(s: ReturnType<Herd['save']> | null): void {
    if (!s) return;
    this.x = num(s.x); this.z = num(s.z); this.heading = num(s.heading); this.walking = s.walking === true; this.until = num(s.until); this.times = num(s.times); this.to = { x: num(s.to?.x), z: num(s.to?.z) }; this.gone = new Set((s.gone ?? []).map(Number)); this.near.clear(); this.lay();
  }
}

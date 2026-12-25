import { Group, Vector3 } from 'three';
import type { Blow, Foe, FoeGroup } from '../combat/Foes';
import { CONFIG } from '../config';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { createRng } from '../core/random';
import type { Noise, Quarry, Senses } from '../world/Senses';
import type { World } from '../world/World';
import { createDeer, HOOFED, type DeerKind, type DeerRig } from './deerModel';
import { WolfAnimator } from './WolfAnimator';

interface Spot { x: number; z: number }
export type GrazerSound = 'snort' | 'bleat' | 'bugle' | 'thump';

/** One deer or elk. */
class Grazer implements Foe {
  readonly position = new Vector3();
  readonly rig: DeerRig;
  readonly animator: WolfAnimator;
  heading = 0; speed = 0; turnRate = 0;
  health: number;
  alive = true;
  /** Seconds since it fell. */
  time = 0;
  /** Where it is walking to, and seconds until it thinks again. */
  goal: Spot | null = null;
  think = Math.random() * 4;
  eating = Math.random() < 0.7;
  gaze: number | null = null;
  /** Seconds before it takes off after the rest, and which way of its own it leans. */
  delay = 0; veer = 0;
  dodge = 0; dodgeTime = 0;
  thrown = new Vector3();
  readonly middle: number;
  readonly girth: number;
  readonly bulk: number;
  onHit: (blow: Blow) => void = () => {};

  constructor(readonly key: string, readonly kind: DeerKind, readonly size: number, male: boolean) {
    this.rig = createDeer(kind, size, male);
    this.animator = new WolfAnimator(this.rig, HOOFED);
    this.health = CONFIG.grazers[kind].toughness;
    this.bulk = CONFIG.grazers[kind].bulk;
    this.middle = 0.85 * size; this.girth = 0.35 * size;
  }
  holds(p: Vector3): boolean {
    const { size } = this, sin = Math.sin(this.heading), cos = Math.cos(this.heading), dx = p.x - this.position.x, dz = p.z - this.position.z, up = p.y - this.position.y;
    const along = dx * sin + dz * cos, a = clamp(along, -0.48 * size, 0.34 * size);
    if (Math.hypot(dx - sin * a, up - 0.84 * size, dz - cos * a) < 0.24 * size) return true;
    // Its neck and head, held up in front.
    const t = clamp((up / size - 0.95) / 0.45), n = (0.36 + 0.3 * t) * size;
    return up > 0.9 * size && Math.hypot(dx - sin * n, up - (0.95 + 0.45 * t) * size, dz - cos * n) < 0.13 * size;
  }
  hit(blow: Blow): void { if (this.alive) this.onHit(blow); }
}

/** A few that keep together: they graze, look up, and bolt as one. */
interface Band { key: string; kind: DeerKind; at: Spot; members: Grazer[]; mode: 'graze' | 'alert' | 'run'; fear: number; from: Spot; way: number; left: number; time: number; look: number; turn: number; call: number }

/** Deer and elk about the country, in bands dealt out by the seed. They want nothing from him but distance. */
export class Grazers {
  readonly group = new Group();
  list: Grazer[] = [];
  onSound: (kind: GrazerSound, at: Vector3, loudness: number) => void = () => {};
  onStep: (g: Grazer, x: number, z: number) => void = () => {};
  /** Others that frighten them. */
  hunters: { group: FoeGroup; within: number }[] = [];
  inView: (x: number, z: number) => boolean = () => false;
  private bands = new Map<string, Band>();
  private gone = new Set<string>();
  private strayed = new Map<string, Spot>();
  private untilScan = 0;
  private fresh = true;
  private next = new Vector3();
  private player: Spot = { x: 0, z: 0 };

  constructor(private world: World, private senses: Senses) { senses.listen((n) => this.hear(n)); }

  enter(world: World): void { this.world = world; this.gone.clear(); this.strayed.clear(); this.clear(); }
  private clear(): void { for (const g of this.list) this.group.remove(g.rig.object); this.list = []; this.bands.clear(); this.untilScan = 0; this.fresh = true; }
  save(): string[] { return [...this.gone]; }
  load(gone: string[] | null): void { if (gone) { this.clear(); this.gone = new Set(gone.map(String)); } }

  /** What the seed puts in one square of country, or null. */
  private dealt(cx: number, cz: number): { key: string; x: number; z: number; kind: DeerKind; count: number; rng: () => number } | null {
    const c = CONFIG.grazers, rng = createRng((this.world.gen.seed ^ Math.imul(cx, 0x1f1f1f1f) ^ Math.imul(cz, 0x5f356495)) >>> 0);
    if (rng() > c.share) return null;
    const kind: DeerKind = rng() < c.elkShare ? 'elk' : 'deer', [low, high] = c[kind].band, count = low + Math.floor(rng() * (high - low + 1));
    for (let i = 0; i < 6; i++) { const x = (cx + 0.15 + rng() * 0.7) * c.cell, z = (cz + 0.15 + rng() * 0.7) * c.cell; if (this.fits(x, z)) return { key: `${cx},${cz}`, x, z, kind, count, rng }; }
    return null;
  }
  /** One band always lives within a short walk of the cabin. */
  private neighbours(): ReturnType<Grazers['dealt']> {
    const home = this.world.shelters.list[0]?.plan;
    if (!home) return null;
    const rng = createRng(this.world.gen.seed ^ 0xdee4), a = rng() * 6.28;
    for (let i = 0; i < 24; i++) { const x = home.x + Math.sin(a + i * 0.7) * (85 + i * 2), z = home.z + Math.cos(a + i * 0.7) * (85 + i * 2); if (this.fits(x, z)) return { key: 'home', x, z, kind: 'deer', count: 3 + Math.floor(rng() * 2), rng }; }
    return null;
  }
  private dry(x: number, z: number): boolean { const s = this.world.gen.sample(x, z), limit = CONFIG.world.size / 2 - 40; return !(s.waterDepth > 0 && s.ice === 0) && !this.world.gen.crags?.face(x, z, 1.5) && Math.abs(x) < limit && Math.abs(z) < limit; }
  private fits(x: number, z: number): boolean {
    if (this.world.shelters.near(x, z, 35)) return false;
    for (const [dx, dz] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) if (!this.dry(x + dx, z + dz)) return false;
    return Math.abs(this.world.gen.sample(x + 5, z).height - this.world.gen.sample(x - 5, z).height) < 5 && Math.abs(this.world.gen.sample(x, z + 5).height - this.world.gen.sample(x, z - 5).height) < 5;
  }

  private scan(at: Spot): void {
    const c = CONFIG.grazers, cx = Math.floor(at.x / c.cell), cz = Math.floor(at.z / c.cell), n = Math.ceil(c.appear / c.cell);
    for (const b of [...this.bands.values()]) if (Math.hypot(b.at.x - at.x, b.at.z - at.z) > c.appear + 45) {
      this.strayed.set(b.key, { ...b.at });
      for (const g of b.members) this.group.remove(g.rig.object);
      this.list = this.list.filter((g) => !b.members.includes(g));
      this.bands.delete(b.key);
    }
    const near: NonNullable<ReturnType<Grazers['dealt']>>[] = [], own = this.neighbours();
    if (own) near.push(own);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = this.dealt(cx + i, cz + j); if (d) near.push(d); }
    for (const d of near) {
      if (this.bands.has(d.key) || this.list.length + d.count > c.most) continue;
      const spot = this.strayed.get(d.key) ?? d, far = Math.hypot(spot.x - at.x, spot.z - at.z);
      if (far > c.appear || (!this.fresh && far < c.appear - 25 && this.inView(spot.x, spot.z)) || far < 30) continue;
      this.bring(d, spot);
    }
    this.fresh = false;
  }
  private bring(d: NonNullable<ReturnType<Grazers['dealt']>>, spot: Spot): void {
    const [small, large] = CONFIG.grazers[d.kind].size, band: Band = { key: d.key, kind: d.kind, at: { x: spot.x, z: spot.z }, members: [], mode: 'graze', fear: 0, from: spot, way: 0, left: 0, time: 0, look: Math.random(), turn: 0, call: 20 + Math.random() * 90 };
    for (let i = 0; i < d.count; i++) {
      const key = `${d.key}#${i}`, male = i === 0, size = male ? large : lerp(small, large, d.rng() * 0.55), a = d.rng() * 6.28, r = 2 + d.rng() * (d.kind === 'elk' ? 9 : 6);
      if (this.gone.has(key)) continue;
      const g = new Grazer(key, d.kind, size, male), at = this.world.freeSpot(spot.x + Math.sin(a) * r, spot.z + Math.cos(a) * r, 0.4);
      g.position.set(at.x, this.world.heightAt(at.x, at.z), at.z);
      g.heading = d.rng() * 6.28;
      g.onHit = (blow) => this.strike(band, g, blow);
      g.animator.onStep = (x, z) => this.onStep(g, x, z);
      band.members.push(g); this.list.push(g); this.group.add(g.rig.object);
    }
    this.bands.set(d.key, band);
  }

  private strike(b: Band, g: Grazer, blow: Blow): void {
    g.health -= blow.power;
    const dx = g.position.x - blow.from.x, dz = g.position.z - blow.from.z, d = Math.hypot(dx, dz) || 1, hard = Math.min(1.4, blow.power), sin = Math.sin(g.heading), cos = Math.cos(g.heading), x = blow.way?.x ?? dx / d, z = blow.way?.z ?? dz / d;
    g.thrown.set(x, 0, z).multiplyScalar((1.5 + 3 * hard) / Math.sqrt(g.bulk));
    g.animator.jolt(x * cos - z * sin, x * sin + z * cos, hard * 0.8);
    g.animator.flinch(x * cos - z * sin, x * sin + z * cos, ((blow.at.x - g.position.x) * sin + (blow.at.z - g.position.z) * cos) / g.size, hard);
    if (g.health <= 0.02) { g.alive = false; g.time = 0; this.gone.add(g.key); }
    this.onSound('bleat', g.position, g.alive ? 0.9 : 0.6);
    this.bolt(b, blow.from);
  }
  /** All of them away from there. */
  private bolt(b: Band, from: Spot): void {
    if (b.mode !== 'run') { const g = b.members.find((m) => m.alive); if (g) this.onSound('snort', g.position, 1); for (const m of b.members) { m.delay = Math.random() * 0.45; m.veer = (Math.random() - 0.5) * 0.5; m.goal = null; } }
    b.mode = 'run'; b.time = 0; b.fear = 1; b.from = { x: from.x, z: from.z };
    b.way = Math.atan2(b.at.x - from.x, b.at.z - from.z) + (Math.random() - 0.5) * 0.7;
    b.left = lerp(...(CONFIG.grazers.runs as [number, number]), Math.random());
  }
  private hear(n: Noise): void {
    for (const b of this.bands.values()) {
      const d = Math.hypot(n.x - b.at.x, n.z - b.at.z);
      if (d > n.reach * CONFIG.grazers.ears) continue;
      if (n.reach > 60 || d < n.reach * 0.35) this.bolt(b, n);
      else if (b.mode !== 'run') { b.fear = Math.min(0.95, b.fear + 0.3); b.from = { x: n.x, z: n.z }; }
    }
  }

  update(player: Quarry & { down: boolean }, dt: number): void {
    const c = CONFIG.grazers, at = (this.player = player.position);
    if (!c.enabled) { if (this.list.length) this.clear(); return; }
    if ((this.untilScan -= dt) <= 0) { this.untilScan = 0.9; this.scan(at); }
    for (const b of this.bands.values()) { this.mind(b, player, dt); for (const g of b.members) this.act(b, g, dt); }
  }

  /** What the band as a whole makes of things. */
  private mind(b: Band, player: Quarry, dt: number): void {
    const c = CONFIG.grazers, up = b.members.filter((g) => g.alive);
    if (!up.length) return;
    b.at = { x: up.reduce((n, g) => n + g.position.x, 0) / up.length, z: up.reduce((n, g) => n + g.position.z, 0) / up.length };
    b.time += dt;
    if ((b.look -= dt) <= 0) {
      b.look = 0.3;
      const g = up[b.turn++ % up.length], d = Math.hypot(player.position.x - g.position.x, player.position.z - g.position.z);
      // Eyes at the sides of its head see nearly all the way round, less well with its nose in the snow.
      const seen = d < 80 ? this.senses.sees(g.position, 1.35 * g.size, null, player, c.eyes * (g.eating ? 0.7 : 1)) : 0;
      if (seen > 0) { b.from = { x: player.position.x, z: player.position.z }; b.fear += seen * c.alarm * 0.3; }
      if (d < (player.prone || player.sneaking ? 5 : 11)) { b.from = player.position; b.fear = 1; }
      for (const h of this.hunters) for (const f of h.group.list) if (f.alive && Math.hypot(f.position.x - b.at.x, f.position.z - b.at.z) < h.within) { b.from = { x: f.position.x, z: f.position.z }; b.fear = 1; }
      if (b.fear >= 1 && (b.mode !== 'run' || b.left < 15)) this.bolt(b, b.from);
    }
    if (b.mode === 'run') {
      b.left -= up.reduce((n, g) => n + g.speed, 0) / up.length * dt;
      if (b.left <= 0 || b.time > 25) { b.mode = 'alert'; b.time = 0; b.fear = 0.6; for (const g of up) g.think = Math.random() * 1.5; }
      return;
    }
    b.fear = Math.max(0, b.fear - dt * 0.055);
    if (b.mode === 'graze' && b.fear > 0.3) { b.mode = 'alert'; b.time = 0; if (Math.random() < 0.5) this.onSound('snort', up[0].position, 0.5); }
    else if (b.mode === 'alert' && b.fear < 0.15) { b.mode = 'graze'; b.time = 0; }
    if (b.kind === 'elk' && b.mode === 'graze' && (b.call -= dt) <= 0) { b.call = 70 + Math.random() * 130; if (up[0].key.endsWith('#0')) this.onSound('bugle', up[0].position, 0.8); }
  }

  private act(b: Band, g: Grazer, dt: number): void {
    const c = CONFIG.grazers[g.kind], p = g.position;
    let want = 0, face = g.heading, agility = 3;
    if (!g.alive) g.time += dt;
    else if (b.mode === 'run') {
      g.eating = false; g.gaze = null;
      if ((g.delay -= dt) <= 0) {
        // They stream along together, each a little its own way, closing up on the rest.
        const away = Math.hypot(b.at.x - p.x, b.at.z - p.z), back = Math.atan2(b.at.x - p.x, b.at.z - p.z);
        face = b.way + g.veer; if (away > 9) face += wrapAngle(back - face) * 0.35;
        want = c.speed * (0.92 + 0.16 * (g.size - Math.floor(g.size))) * (g.health < c.toughness * 0.6 ? 0.7 : 1);
        agility = 3.2;
        if (!this.dry(p.x + Math.sin(face) * 11, p.z + Math.cos(face) * 11)) { for (const turn of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) if (this.dry(p.x + Math.sin(face + turn) * 11, p.z + Math.cos(face + turn) * 11)) { b.way += turn * 0.5; face += turn; break; } }
      }
    } else if (b.mode === 'alert') {
      g.eating = false;
      // Stock still, every head turned the one way.
      const to = Math.atan2(b.from.x - p.x, b.from.z - p.z), off = wrapAngle(to - g.heading);
      g.gaze = off;
      if (Math.abs(off) > 1.5 && b.time > g.veer + 0.4) { face = to; want = 0.35; agility = 1.6; }
    } else {
      g.gaze = g.eating ? null : Math.sin(b.time * 0.6 + g.size * 40) * 1.1;
      if ((g.think -= dt) <= 0) {
        if (g.eating || Math.random() < 0.35) {
          g.eating = false; g.think = 1.5 + Math.random() * 3.5;
          if (Math.random() < 0.65) { const a = Math.atan2(b.at.x - p.x, b.at.z - p.z), far = Math.hypot(b.at.x - p.x, b.at.z - p.z), w = far > 8 ? a + (Math.random() - 0.5) : Math.random() * 6.28, r = 2 + Math.random() * 5, x = p.x + Math.sin(w) * r, z = p.z + Math.cos(w) * r; if (this.dry(x, z)) g.goal = { x, z }; }
        } else { g.eating = true; g.think = 5 + Math.random() * 10; }
      }
      if (g.goal) {
        g.eating = false; g.think = Math.max(g.think, 0.4);
        const d = Math.hypot(g.goal.x - p.x, g.goal.z - p.z);
        if (d < 0.7 || g.dodgeTime > 0.3) { g.goal = null; g.eating = true; g.think = 5 + Math.random() * 9; } else { face = Math.atan2(g.goal.x - p.x, g.goal.z - p.z); want = 0.95; agility = 1.8; }
      }
    }
    const before = g.heading;
    if (g.alive) {
      if ((g.dodgeTime -= dt) > 0) face += g.dodge;
      g.heading = wrapAngle(before + wrapAngle(face - before) * (1 - Math.exp(-agility * dt)));
      g.turnRate = wrapAngle(g.heading - before) / Math.max(dt, 1e-3);
    }
    g.speed = damp(g.speed, want, g.alive ? (want > 3 ? 2.6 : 3.5) : 5, dt);
    this.move(g, dt);
    const far = Math.hypot(p.x - this.player.x, p.z - this.player.z), shown = far < 22 || this.inView(p.x, p.z);
    g.rig.object.visible = shown;
    if (!shown && far > 50) { g.rig.object.position.copy(p); return; }
    if (!g.alive && g.time > 6) return;
    g.rig.detail(far);
    g.animator.update({ position: p, heading: g.heading, speed: g.speed, turnRate: g.turnRate, gaze: g.gaze, crouch: 0, snarl: 0, leap: null, afraid: b.mode === 'run' && g.delay <= 0, dead: !g.alive, graze: g.eating && g.speed < 0.4 ? 1 : 0, heightAt: (x, z) => this.world.heightAt(x, z) }, dt);
  }

  private move(g: Grazer, dt: number): void {
    const step = g.speed * dt, p = g.position, flung = g.thrown.lengthSq() > 0.01;
    if (step < 1e-5 && !flung) return;
    this.next.set(p.x + Math.sin(g.heading) * step + g.thrown.x * dt, 0, p.z + Math.cos(g.heading) * step + g.thrown.z * dt);
    g.thrown.multiplyScalar(Math.exp(-6 * dt));
    const wet = !this.dry(this.next.x + Math.sin(g.heading), this.next.z + Math.cos(g.heading)) || !!this.world.gen.crags?.bars(p.x, p.z, this.next.x + Math.sin(g.heading) * 0.5, this.next.z + Math.cos(g.heading) * 0.5);
    if (wet) this.next.copy(p);
    for (const o of this.list) if (o !== g && o.alive) { const dx = this.next.x - o.position.x, dz = this.next.z - o.position.z, d = Math.hypot(dx, dz), gap = 0.75 * (g.size + o.size) * 0.8; if (d < gap && d > 1e-4) { this.next.x += (dx / d) * (gap - d) * 0.35; this.next.z += (dz / d) * (gap - d) * 0.35; } }
    this.world.resolveCollisions(this.next, 0.34);
    const got = Math.hypot(this.next.x - p.x, this.next.z - p.z);
    p.set(this.next.x, this.world.heightAt(this.next.x, this.next.z), this.next.z);
    if (g.alive && got < step * 0.45 && g.dodgeTime <= 0) { g.dodge = (Math.random() < 0.5 ? -1 : 1) * (wet ? 2 : 1.2); g.dodgeTime = 0.45 + Math.random() * 0.4; }
  }
}

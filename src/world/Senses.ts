import { Vector3 } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp, smoothstep, wrapAngle } from '../core/math';
import { PROPS } from './props/catalog';
import type { World } from './World';

const DEG = Math.PI / 180;
export type NoiseKind = keyof typeof CONFIG.senses.noise;
/** Something that could be heard out to `reach` metres. */
export interface Noise { kind: NoiseKind; x: number; z: number; reach: number }
/** Whoever is being looked for. */
export interface Quarry { position: Vector3; velocity: Vector3; sneaking: boolean; prone?: boolean;
  /** 0 in the open to 1 deep in brush or snow, which only helps lying down. */
  cover?: number }
/** One spot on a trail. Later ones are fresher. */
export interface Track { x: number; z: number; order: number; age: number }

/** What hunters can hear, see and follow. It decides nothing itself: they ask, and choose what to do. */
export class Senses {
  /** Set each frame: 0 to 1 each. `lit` is how much firelight falls on the player. */
  night = 0; storm = 0; snow = 0; lit = 0;
  /** Which way his headlamp points, while it is on. */
  beam: number | null = null;
  readonly tracks: Track[] = [];
  /** Bright things on the ground that draw whoever sees them away from him. Set each frame. */
  lures: readonly { x: number; y: number; z: number; /** From how far, if not as far as a flare. */ draws?: number }[] = [];
  /** For the debug view: called with each noise and each look. */
  watch: { noise(n: Noise): void; look(from: Vector3, to: Vector3, seen: number): void } | null = null;
  private ears = new Set<(n: Noise) => void>();
  private order = 0;
  private eye = new Vector3();
  private p = new Vector3();

  constructor(private world: World) {}

  enter(world: World): void { this.world = world; this.tracks.length = 0; }

  /** Be told of every noise. Returns a way to stop. */
  listen(ear: (n: Noise) => void): () => void { this.ears.add(ear); return () => this.ears.delete(ear); }

  /** How far a noise carries from here now. */
  carry(kind: NoiseKind, x: number, z: number, scale = 1): number {
    const c = CONFIG.senses, room = this.world.shelters.at(x, z);
    return c.noise[kind] * scale * (1 - c.stormCovers * this.storm) * (room ? lerp(c.wallsMuffle, 1, room.swing * 0.7) : 1);
  }
  make(kind: NoiseKind, x: number, z: number, scale = 1): Noise {
    const noise = { kind, x, z, reach: this.carry(kind, x, z, scale) };
    this.watch?.noise(noise);
    for (const ear of this.ears) ear(noise);
    return noise;
  }

  /** How squarely his headlamp shines on a spot, 0 to 1. */
  private lampOn(x: number, z: number, q: Quarry): number {
    if (this.beam === null) return 0;
    const off = Math.abs(wrapAngle(Math.atan2(x - q.position.x, z - q.position.z) - this.beam)), half = (CONFIG.headlamp.width / 2) * DEG;
    return (1 - smoothstep(half, half * 1.8, off)) * this.night;
  }

  /** How far off he could be made out in the open, before anything in the way. `shone` is how much his headlamp is on whoever looks. */
  sightRange(q: Quarry, shone = 0): number {
    const c = CONFIG.senses, lamp = CONFIG.headlamp, still = Math.hypot(q.velocity.x, q.velocity.z) < 0.3;
    const plain = lerp(c.seeByDay, c.seeByNight, this.night) * (still ? c.stillHides : 1);
    // Light gives him away in the dark, and does little by day.
    const hides = q.prone ? c.proneHides * (1 - c.coverHides * (q.cover ?? 0)) : q.sneaking ? c.sneakHides : 1;
    // Keeping low is little use with a lamp on his head.
    return Math.max(plain, lerp(0, c.seeLit, this.lit * this.night), lamp.beamShows * shone) * (this.beam === null ? hides : lerp(hides, 1, lamp.undoesHiding * this.night)) * (1 - c.stormBlinds * this.storm);
  }

  /** How plainly `q` is seen from a pair of eyes: 0 not at all, 1 unmistakable. `heading` null looks all round, and `keen` eyes see further. */
  sees(from: Vector3, eyeHeight: number, heading: number | null, q: Quarry, keen = 1): number {
    const shone = this.lampOn(from.x, from.z, q), range = this.sightRange(q, shone) * keen, dx = q.position.x - from.x, dz = q.position.z - from.z, d = Math.hypot(dx, dz);
    let seen = clamp((1 - d / range) * 1.6);
    if (seen > 0 && heading !== null && d > 1.5) {
      const facing = (Math.sin(heading) * dx + Math.cos(heading) * dz) / d;
      // Light falling all round them turns even a turned back.
      seen *= Math.max(clamp((facing + 0.25) / 0.6), 0.4 * shone);
    }
    if (seen > 0) seen *= this.clear(this.eye.copy(from).setY(from.y + eyeHeight), this.p.copy(q.position).setY(q.position.y + (q.prone ? 0.32 : q.sneaking ? 0.85 : 1.35)).clone());
    this.watch?.look(from, q.position, seen);
    return seen;
  }

  /** The nearest lure that can be seen from here. */
  lureFrom(from: Vector3, eyeHeight: number): { x: number; z: number } | null {
    if (!this.lures.length) return null;
    const c = CONFIG.flare, range = lerp(c.drawsByDay, c.drawsByNight, this.night) * (1 - CONFIG.senses.stormBlinds * this.storm);
    let best: { x: number; z: number } | null = null, least = range;
    for (const l of this.lures) {
      const d = Math.hypot(l.x - from.x, l.z - from.z);
      // Close by, its hissing and the red light on everything are enough.
      if (d < least && d < (l.draws ?? range) && (d < 9 || this.clear(this.eye.copy(from).setY(from.y + eyeHeight).clone(), this.p.set(l.x, l.y + 0.5, l.z).clone()) > 0.03)) { least = d; best = l; }
    }
    return best;
  }

  /** What is left of a line of sight after hills, walls, trunks and boughs: 0 blocked, 1 clear. */
  clear(a: Vector3, b: Vector3): number {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < 0.5) return 1;
    let left = 1;
    for (const p of this.world.propsNear((a.x + b.x) / 2, (a.z + b.z) / 2, d / 2 + 1)) {
      const def = PROPS[p.kind];
      if (def.layer !== 'large') continue;
      const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (d * d)), off = Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
      // Close up, he is beside the tree and not behind it.
      if (t * d < 0.8 || (1 - t) * d < 0.35) continue;
      const line = a.y + (b.y - a.y) * t - this.world.heightAt(p.x, p.z);
      if (def.vault !== undefined) { if (line < def.vault * p.scale && off < p.radius + p.half) return 0; continue; }
      if (def.low) continue;
      if (def.surface === 'rock') { if (line < (def.height ?? 0) * p.scale && off < p.radius * 0.9) return 0; continue; }
      if (off < p.radius * 1.15) left *= 0.25;
      else if (def.canopy && !def.open && (!def.surface || def.surface === 'leaf') && off < def.canopy * p.scale * 0.6) left *= CONFIG.senses.boughsHide;
      if (left < 0.04) return 0;
    }
    const step = 0.22, near = this.world.shelters.list.filter((s) => Math.hypot(s.plan.x - (a.x + b.x) / 2, s.plan.z - (a.z + b.z) / 2) < d / 2 + 6);
    const at = this.eye.clone();
    if (near.length) for (let s = 0; s < d; s += step) {
      at.lerpVectors(a, b, s / d);
      if (near.some((o) => o.stops(at))) return 0;
    }
    for (let s = 2; s < d - 1; s += 2.5) { at.lerpVectors(a, b, s / d); if (this.world.gen.sample(at.x, at.z).height > at.y) return 0; }
    return left;
  }

  /** Leave a mark in the snow. */
  step(x: number, z: number): void {
    const last = this.tracks[this.tracks.length - 1];
    if (last && Math.hypot(last.x - x, last.z - z) < 1.2) return;
    this.tracks.push({ x, z, order: this.order++, age: 0 });
    if (this.tracks.length > CONFIG.senses.trackLength) this.tracks.shift();
  }
  /** The freshest mark close by, newer than `after`. */
  trackNear(x: number, z: number, reach: number, after = -1): Track | null {
    for (let i = this.tracks.length - 1; i >= 0; i--) { const t = this.tracks[i]; if (t.order <= after) return null; if (Math.hypot(t.x - x, t.z - z) < reach) return t; }
    return null;
  }

  /** Falling snow ages tracks faster. */
  update(dt: number): void {
    const rate = dt * (1 + this.snow * CONFIG.senses.snowFills);
    for (const t of this.tracks) t.age += rate;
    while (this.tracks.length && this.tracks[0].age > CONFIG.senses.trackLasts) this.tracks.shift();
  }
}

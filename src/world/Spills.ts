import { Group, Vector3, type Mesh } from 'three';
import { CONFIG } from '../config';
import { clamp, smoothstep } from '../core/math';
import { createFlame, dropFlame, setFlame, type Flame } from '../render/flame';
import type { Puffs } from '../render/Puffs';
import { shared } from '../render/uniforms';
import type { Blaze } from './Fires';
import type { Shelter } from './shelters/Shelters';
import type { World } from './World';

interface Pool { x: number; y: number; z: number; flame: Flame; size: number; /** Seconds after it broke that the fuel gets here. */ after: number }
interface Spill extends Blaze { pools: Pool[]; age: number; left: number; smoke: number }

/** Marks left on the ground before the oldest is cleared away. */
const SCARS = 8;

/** Burning fuel lying on the ground. It spreads, runs a little downhill, and burns whatever is in it or against it. */
export class Spills {
  readonly group = new Group();
  readonly list: Spill[] = [];
  /** Lays scorched ground, and takes it up again. */
  scorch: { lay(x: number, z: number, size: number): Mesh; clear(mesh: Mesh): void } | null = null;
  /** Fire against a door, shutter or boards. */
  onEat: (shelter: Shelter, at: Vector3, broken: boolean) => void = () => {};
  private scars: Mesh[] = [];
  private tick = 0;
  private at = new Vector3(); private drift = new Vector3();

  constructor(private world: World) {}
  enter(world: World): void {
    for (const s of this.list) for (const p of s.pools) dropFlame(p.flame);
    for (const m of this.scars) this.scorch?.clear(m);
    this.list.length = this.scars.length = 0;
    this.world = world;
  }

  /** Whether a wall stands between two spots. */
  private walled(ax: number, az: number, bx: number, bz: number, y: number): boolean {
    const near = this.world.shelters.list.filter((s) => Math.hypot(s.plan.x - ax, s.plan.z - az) < 12);
    if (!near.length) return false;
    for (let i = 1; i <= 6; i++) { this.at.set(ax + ((bx - ax) * i) / 6, y + 0.35, az + ((bz - az) * i) / 6); if (near.some((s) => s.stops(this.at))) return true; }
    return false;
  }

  spill(x: number, z: number): void {
    const c = CONFIG.molotov, { world } = this, y = world.heightAt(x, z), n = 13;
    const downX = clamp((world.heightAt(x - 0.8, z) - world.heightAt(x + 0.8, z)) / 1.6, -0.7, 0.7), downZ = clamp((world.heightAt(x, z - 0.8) - world.heightAt(x, z + 0.8)) / 1.6, -0.7, 0.7);
    const pools: Pool[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + x, out = c.radius * 0.82 * Math.sqrt(i / (n - 1)), run = i ? c.runs * (0.4 + (i % 3) * 0.45) : 0;
      const px = x + Math.cos(a) * out + downX * run, pz = z + Math.sin(a) * out + downZ * run;
      if (i && this.walled(x, z, px, pz, y)) continue;
      const size = 0.85 + 0.4 * ((i * 0.618) % 1), flame = createFlame(1.75 * size, 1.2 * size, 0, 0.32);
      flame.position.set(px, world.heightAt(px, pz) - 0.02, pz);
      this.group.add(flame);
      pools.push({ x: px, y: flame.position.y, z: pz, flame, size, after: 0.05 + (Math.hypot(px - x, pz - z) / c.radius) * 0.35 });
    }
    this.list.push({ x, y, z, heat: 0, power: 1.8, pools, age: 0, left: c.burnSeconds, smoke: 0 });
    const site = world.siteAt(x, z);
    if (this.scorch && !site.indoors && !site.ice && !site.waterDepth) {
      const scar = this.scorch.lay(x + downX * c.runs * 0.5, z + downZ * c.runs * 0.5, c.radius * 0.72);
      this.group.add(scar);
      if (this.scars.push(scar) > SCARS) this.scorch.clear(this.scars.shift()!);
    }
  }

  /** How hard it burns here, 0 to 1. */
  burnsAt(x: number, z: number): number {
    let most = 0;
    for (const s of this.list) { if (Math.abs(s.x - x) + Math.abs(s.z - z) > 9) continue; for (const p of s.pools) if (s.age > p.after) most = Math.max(most, s.heat * smoothstep(0.85, 0.5, Math.hypot(p.x - x, p.z - z))); }
    return most;
  }
  /** How plainly the light of it shows someone up. */
  shownAt(x: number, z: number): number { return this.list.reduce((most, s) => Math.max(most, s.heat * (1 - smoothstep(6, 17, Math.hypot(s.x - x, s.z - z)))), 0); }
  /** Somewhere to run for anyone this close to one, or null. */
  flee(x: number, z: number, margin: number): { x: number; z: number } | null {
    let near: Spill | null = null, least = 0.8 + margin;
    for (const s of this.list) for (const p of s.pools) { const d = Math.hypot(p.x - x, p.z - z); if (d < least) { least = d; near = s; } }
    if (!near) return null;
    // Straight out from the middle of it. Caught in the very middle, any way will do.
    let dx = x - near.x, dz = z - near.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { dx = Math.sin(near.x * 7); dz = Math.cos(near.x * 7); d = 1; }
    return this.world.freeSpot(x + (dx / d) * 5, z + (dz / d) * 5, 0.4);
  }
  /** Whether going straight there would mean walking through one. */
  bars(from: { x: number; z: number }, to: { x: number; z: number }): boolean {
    const dx = to.x - from.x, dz = to.z - from.z, dd = dx * dx + dz * dz || 1;
    return this.list.some((s) => Math.hypot(s.x - from.x, s.z - from.z) < 8 && s.pools.some((p) => { const t = clamp(((p.x - from.x) * dx + (p.z - from.z) * dz) / dd); return Math.hypot(from.x + dx * t - p.x, from.z + dz * t - p.z) < 0.95; }));
  }

  update(weather: { rain: number; snow: number }, puffs: Puffs, dt: number): void {
    const wears = 1 + weather.rain * 0.7 + Math.min(1, weather.snow / 2.5) * 0.35;
    this.tick += dt;
    const eats = this.tick > 0.5;
    for (const s of [...this.list]) {
      s.age += dt;
      s.left -= dt * wears;
      if (s.left <= 0) { for (const p of s.pools) dropFlame(p.flame); this.list.splice(this.list.indexOf(s), 1); continue; }
      s.heat = smoothstep(0, 0.35, s.age) * smoothstep(0, 4.5, s.left);
      // It goes up in a rush, and then settles to a steady burn that draws in from the edges.
      for (const p of s.pools) setFlame(p.flame, smoothstep(p.after, p.after + 0.18, s.age) * smoothstep(0, 1.5 + p.after * 9, s.left), p.size * (1 + 1.1 * Math.exp(-Math.max(0, s.age - p.after) * 2.6)));
      if ((s.smoke -= dt) <= 0) {
        s.smoke = 0.1;
        const p = s.pools[Math.floor(Math.random() * s.pools.length)];
        puffs.emit(this.at.set(p.x, p.y + 1.1, p.z), this.drift.set(shared.uWind.value * 0.7 + Math.random() * 0.4, 2.4 + Math.random() * 1.4, 0.3), 3.4, 0.75, 0.26 * s.heat, [0.05, 0.047, 0.045], -0.12);
        if (Math.random() < s.heat) puffs.emit(this.at.setY(p.y + 0.5), this.drift.set((Math.random() - 0.5) * 2, 2 + Math.random() * 2.6, (Math.random() - 0.5) * 2), 1.1, 0.024, 1, [5, 1.7, 0.35], 0.4);
      }
      if (eats) this.eat(s, this.tick);
    }
    if (eats) this.tick = 0;
  }

  /** Doors, shutters and boards with fire against them do not last. */
  private eat(s: Spill, dt: number): void {
    for (const shelter of this.world.shelters.list) {
      if (Math.hypot(shelter.plan.x - s.x, shelter.plan.z - s.z) > 11) continue;
      for (const b of shelter.barriers) {
        if (b.broken) continue;
        const o = b.opening, { halfX, halfZ } = shelter.layout, at = shelter.toWorld(o.wall === 'left' ? -halfX : o.wall === 'right' ? halfX : o.along, o.wall === 'front' ? halfZ : o.wall === 'back' ? -halfZ : o.along);
        if (s.pools.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < 0.55 + o.width / 2)) { const broken = b.hit(CONFIG.molotov.eatsWood * s.heat * dt); this.onEat(shelter, this.at.set(at.x, shelter.floor + 1, at.z), broken); }
      }
    }
  }
}

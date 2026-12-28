import { Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Rng } from '../core/random';
import type { Parts } from '../game/parts';
import type { NoiseKind } from '../world/Senses';
import type { Surprise } from './types';

const LUMPS = 240;
interface Lump { across: number; back: number; size: number; spin: number }

/** In steep country a gunshot can bring the slope down. Whatever is under it is buried, him included. */
export class Avalanche implements Surprise {
  readonly id = 'avalanche';
  readonly object = new Group();
  private snow = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshStandardMaterial({ color: 0xe6eef7, roughness: 1, flatShading: true }), LUMPS);
  private lumps: Lump[] = [];
  /** Down the hill from the top, a point every metre. */
  private path: { x: number; z: number }[] = [];
  private front = 0;
  private wait = 0;
  running = false;
  private done = true;
  private ready = false;
  private caught = false;
  private m = new Matrix4(); private q = new Quaternion(); private v = new Vector3(); private s = new Vector3(); private axis = new Vector3(1, 0, 0);

  constructor() { this.snow.frustumCulled = false; this.snow.castShadow = true; this.snow.visible = false; this.object.add(this.snow); }
  enter(_: Parts, __: Rng, dealt: boolean): void { this.done = !dealt; this.running = this.ready = false; this.snow.visible = false; this.path = []; }

  hear(g: Parts, kind: NoiseKind, x: number, z: number): void {
    if (this.done || this.running || !this.ready || !['shot', 'ar15Bare', 'machinegun', 'pistolBare'].includes(kind)) return;
    // Up the steepest way from here, then back down as snow would go.
    const { gen } = g.world, h = (a: number, b: number) => gen.sample(a, b).height;
    let best = { rise: 0, x, z };
    for (let a = 0; a < 6.28; a += 0.26) { const px = x + Math.sin(a) * 48, pz = z + Math.cos(a) * 48, rise = h(px, pz) - h(x, z); if (rise > best.rise) best = { rise, x: px, z: pz }; }
    if (best.rise < CONFIG.surprises.steep * 48 || g.world.shelters.near(x, z, 30)) return;
    this.path = [];
    let px = best.x, pz = best.z, wx = x - px, wz = z - pz;
    for (let i = 0; i < 125; i++) {
      this.path.push({ x: px, z: pz });
      const gx = h(px + 1.5, pz) - h(px - 1.5, pz), gz = h(px, pz + 1.5) - h(px, pz - 1.5), l = Math.hypot(wx, wz) || 1;
      // It leans towards the shot that loosed it, until it is past.
      const tx = x - px, tz = z - pz, far = Math.hypot(tx, tz) || 1, lean = i < 60 && far > 3 ? 1.1 : 0;
      wx = (wx / l) * 1.5 - gx * 0.55 + (tx / far) * lean; wz = (wz / l) * 1.5 - gz * 0.55 + (tz / far) * lean;
      const n = Math.hypot(wx, wz) || 1, to = { x: px + wx / n, z: pz + wz / n }, s = gen.sample(to.x, to.z);
      // It runs out on the flat, or into water.
      if (i > 45 && Math.hypot(gx, gz) < 0.35 || g.world.shelters.near(to.x, to.z, 12)) break;
      if (s.waterDepth > 0 && s.ice === 0) break;
      px = to.x; pz = to.z;
    }
    if (this.path.length < 40) { this.path = []; return; }
    this.lumps = Array.from({ length: LUMPS }, () => ({ across: (Math.random() + Math.random() - 1) * CONFIG.surprises.slideWide, back: Math.random() ** 1.5 * 20, size: 0.16 + Math.random() ** 3 * 0.85, spin: 1 + Math.random() * 3 }));
    this.running = true; this.front = 0; this.wait = 1.5; this.caught = false;
    g.playAt('crash', best, 1.5, 70); g.playAt('ice', best, 1.2, 70);
  }
  update(g: Parts, free: boolean, dt: number): boolean {
    this.ready = free;
    if (!this.running) return false;
    if ((this.wait -= dt) > 0) return false;
    const before = this.front, first = before === 0, end = this.path.length - 1, { puffs, world, player } = g;
    this.front = Math.min(end, this.front + dt * CONFIG.surprises.slideFast * (1 - 0.6 * (this.front / end) ** 3));
    const along = (d: number) => { const i = Math.max(0, Math.min(end - 1, Math.floor(d))), a = this.path[i], b = this.path[i + 1]; return { x: a.x + (b.x - a.x) * (d - i), z: a.z + (b.z - a.z) * (d - i), sx: b.z - a.z, sz: a.x - b.x, wx: b.x - a.x, wz: b.z - a.z }; };
    this.snow.visible = true;
    this.lumps.forEach((l, i) => {
      const p = along(Math.max(0, this.front - l.back)), x = p.x + p.sx * l.across, z = p.z + p.sz * l.across, y = world.gen.sample(x, z).height;
      this.v.set(x, y + l.size * 0.35 + Math.abs(Math.sin(this.front * 0.35 * l.spin + i)) * 0.5 * (this.front < end ? 1 : 0), z);
      this.q.setFromAxisAngle(this.axis, this.front * 0.4 * l.spin + i);
      this.snow.setMatrixAt(i, this.m.compose(this.v, this.q, this.s.set(l.size * (0.8 + (i % 5) * 0.12), l.size * (0.55 + (i % 3) * 0.14), l.size * (0.8 + (i % 4) * 0.16)).multiplyScalar(this.front < l.back ? 0.001 : 1)));
      if (this.front < end && Math.random() < dt * 9) puffs.emit(this.v, new Vector3(p.wx * 7 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, p.wz * 7 + (Math.random() - 0.5) * 3), 1.6 + Math.random() * 1.4, 0.9 + Math.random() * 1.3, 0.5);
    });
    this.snow.instanceMatrix.needsUpdate = true;
    if (Math.floor(before / 9) !== Math.floor(this.front / 9)) { const p = along(this.front); g.playAt('crash', p, 1.5, 60); g.playAt('thump', p, 1.4, 60); g.rig.kick(Math.max(0, 0.5 - Math.hypot(p.x - player.position.x, p.z - player.position.z) / 120)); }
    // Under it.
    const under = (x: number, z: number) => { for (let d = Math.max(0, this.front - 7); d <= this.front; d++) { const p = this.path[Math.floor(d)]; if (Math.hypot(p.x - x, p.z - z) < CONFIG.surprises.slideWide * 0.75) return true; } return false; };
    if (this.front < end) {
      const at = along(this.front), way = { x: at.wx, z: at.wz };
      for (const f of [...g.zombies.list, ...g.survivors.list, ...g.wolves.list]) if (f.alive && under(f.position.x, f.position.z)) f.hit({ power: 6, from: new Vector3(f.position.x - way.x * 3, f.position.y + 1, f.position.z - way.z * 3), at: new Vector3(f.position.x, f.position.y + 1, f.position.z), way, by: 'hands' });
      if (!this.caught && !player.down && under(player.position.x, player.position.z)) {
        this.caught = true;
        if (g.garage.ridden) g.garage.getOff(6); else player.fling(Math.atan2(way.x, way.z), 5);
        g.condition.hurt(CONFIG.surprises.slideHurts, 'The slope came down on you.');
        g.hud.notify('You dig yourself out');
      }
    } else { this.running = false; this.done = true; }
    return first;
  }
  save() { return { done: this.done || this.running }; }
  load(s: { done: boolean }): void { this.done = s.done === true; }
}

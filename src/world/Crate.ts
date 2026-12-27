import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector2, Vector3, type Material, type Sprite } from 'three';
import { Trunk } from '../car/Trunk';
import { CONFIG } from '../config';
import { Fall } from '../core/Fall';
import { damp } from '../core/math';
import { num } from '../game/Save';
import { fuse } from '../render/fuse';
import type { Puffs } from '../render/Puffs';
import { glow } from './Tower';
import type { World } from './World';

const W = 1.86, D = 1.4, H = 0.74, FLOOR = 0.3, REACH = 1.95;

/** Everything he will need, dropped after him in a box. */
export class Crate {
  readonly object = new Group();
  private bed = new Group();
  readonly trunk = new Trunk(this.bed);
  readonly position = new Vector3();
  heading = 0;
  private lid = new Group();
  private lamp: Sprite = glow(0xff3a1c);
  private lift = 0;
  private time = 0;
  private falling = false;
  private ground = 0;
  /** The colour of the air, for what it throws up. */
  airTint = { r: 1, g: 1, b: 1 };
  /** It has come down. */
  landed = false;
  onLand: () => void = () => {};
  onSound: (what: 'lid') => void = () => {};

  constructor() {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: Material, to: Group) => { const mesh = new Mesh(new BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; to.add(mesh); };
    const side = new MeshStandardMaterial({ color: 0x69745a, roughness: 0.85 }), edge = new MeshStandardMaterial({ color: 0x23282a, roughness: 0.55, metalness: 0.4 }), foam = new MeshStandardMaterial({ color: 0x5a5d5a, roughness: 1 }), body = new Group();
    for (const s of [-1, 1]) {
      box(W, H, 0.06, 0, H / 2 + 0.06, s * (D / 2 - 0.03), side, body); box(0.06, H, D - 0.12, s * (W / 2 - 0.03), H / 2 + 0.06, 0, side, body);
      box(0.12, 0.1, D + 0.04, s * 0.6, 0.05, 0, edge, body);
      for (const t of [-1, 1]) box(0.09, H + 0.02, 0.09, s * (W / 2 - 0.02), H / 2 + 0.06, t * (D / 2 - 0.02), edge, body);
      box(0.3, 0.035, 0.04, 0, H * 0.6, s * (D / 2 + 0.02), edge, body);
    }
    box(W - 0.1, 0.05, D - 0.1, 0, FLOOR - 0.03, 0, foam, body);
    // Hinged along the far side.
    this.lid.position.set(0, H + 0.06, -D / 2 + 0.03);
    box(W + 0.03, 0.07, D + 0.03, 0, 0.03, D / 2 - 0.03, side, this.lid); for (const s of [-1, 1]) box(0.08, 0.09, D + 0.05, s * 0.6, 0.03, D / 2 - 0.03, edge, this.lid);
    fuse(body, []); fuse(this.lid, []);
    // The same packing as the back of a car, which lies two metres behind its middle.
    this.bed.position.set(0, FLOOR, 1.72);
    this.lamp.position.set(W / 2 - 0.1, H + 0.22, -D / 2 + 0.1);
    this.object.add(body, this.lid, this.bed, this.lamp);
    this.object.visible = false;
  }

  hide(): void { this.object.visible = this.landed = this.falling = this.trunk.open = false; this.lift = 0; this.trunk.clear(); }
  /** Pushed out of the helicopter at `from`, to come down at `x`, `z`. */
  fall(world: World, from: Vector3, x: number, z: number, heading: number, armed: boolean): void {
    this.trunk.fill(armed, 'all');
    this.heading = heading;
    this.ground = world.heightAt(x, z) - 0.05;
    this.drop.begin(from, this.position.set(x, this.ground, z), 1);
    this.position.copy(from);
    this.object.visible = this.falling = true;
    this.time = this.settled = 0;
    this.tip.set(0, 0); this.rock.set(0, 0);
  }
  /** Still coming down. */
  get aloft(): boolean { return this.falling; }
  private drop = new Fall(CONFIG.drop.crateFallsAt, 0.6);
  /** How far it leans, over its long side and its short one, and how fast that is changing. */
  private tip = new Vector2();
  private rock = new Vector2();
  private hop = 0;
  private settled = 0;

  /** Turning over slowly in the air. The first corner to touch throws it back up, and it rocks until it lies flat. */
  private tumble(dt: number): void {
    const t = this.time, { tip, rock } = this;
    if (this.falling) {
      const grows = Math.min(1, t / 1.6), x = 0.42 * grows * Math.sin(t * 2.1), z = 0.34 * grows * Math.sin(t * 1.5 + 0.6);
      rock.set((x - tip.x) / Math.max(dt, 1e-3), (z - tip.y) / Math.max(dt, 1e-3)); tip.set(x, z);
      return;
    }
    if (this.settled > 3) return;
    this.settled += dt;
    this.hop -= 9.81 * dt;
    this.position.y += this.hop * dt;
    if (this.position.y < this.ground) { this.position.y = this.ground; this.hop = this.hop < -1.2 ? -this.hop * 0.25 : 0; }
    // Its own weight pulls it flat, and the snow takes the swing out of it.
    const eases = this.position.y > this.ground + 0.02 ? 0.4 : 7;
    for (const [k, rest] of [['x', 0.03], ['y', -0.02]] as const) { rock[k] += ((rest - tip[k]) * 95 - rock[k] * eases) * dt; tip[k] += rock[k] * dt; }
  }

  save() { return this.landed || this.falling ? { x: this.position.x, z: this.position.z, heading: this.heading, trunk: this.trunk.save() } : null; }
  /** Straight onto the ground, with whatever was left in it. */
  load(s: ReturnType<Crate['save']>, world: World, armed: boolean): void {
    if (!s) return;
    this.fall(world, this.position.set(num(s.x), world.heightAt(num(s.x), num(s.z)) + 1, num(s.z)).clone(), num(s.x), num(s.z), num(s.heading), armed);
    this.position.set(num(s.x), this.ground, num(s.z)); this.tip.set(0.03, -0.02); this.settled = 9; this.falling = false; this.landed = true;
    this.trunk.load({ ...s.trunk, open: false });
  }

  /** How near he is to it, facing it, or null. */
  behind(him: Vector3, heading: number): number | null {
    if (!this.landed) return null;
    const dx = this.position.x - him.x, dz = this.position.z - him.z, d = Math.hypot(dx, dz);
    return d < REACH && (Math.sin(heading) * dx + Math.cos(heading) * dz) / (d || 1) > 0.3 ? d : null;
  }
  /** A strip of light under the lid, for the one light all small fires share. */
  get shines(): { x: number; y: number; z: number; heat: number; power: number; lamp: Vector3 } | null {
    if (this.lift < 0.2 || !this.landed) return null;
    const p = this.bulb.set(0, 1.35, 0.25).applyAxisAngle(this.object.up, this.heading).add(this.position);
    return { x: p.x, y: p.y, z: p.z, heat: 0.8, power: 0.26, lamp: p };
  }
  private bulb = new Vector3();
  openLid(on: boolean): void { this.trunk.open = on; this.onSound('lid'); }

  /** Keep someone out of it. */
  resolve(p: Vector3, radius: number): void {
    if (!this.landed) return;
    const s = Math.sin(this.heading), c = Math.cos(this.heading), dx = p.x - this.position.x, dz = p.z - this.position.z, x = dx * c - dz * s, z = dx * s + dz * c, X = W / 2 + radius, Z = D / 2 + radius;
    if (Math.abs(x) >= X || Math.abs(z) >= Z) return;
    const out = X - Math.abs(x) < Z - Math.abs(z) ? { x: Math.sign(x) * X, z } : { x, z: Math.sign(z) * Z };
    p.x = this.position.x + out.x * c + out.z * s; p.z = this.position.z - out.x * s + out.z * c;
  }

  update(puffs: Puffs, eye: Vector3, dt: number): void {
    if (!this.object.visible) return;
    this.time += dt;
    if (this.falling) {
      const down = this.drop.update(dt);
      this.position.copy(this.drop.position);
      if (down) {
        this.hop = 0.1 * -this.drop.velocity.y; this.rock.multiplyScalar(-1.5); this.falling = false; this.landed = true;
        const { r, g, b } = this.airTint, tint: [number, number, number] = [r * 1.3 + 0.03, g * 1.3 + 0.03, b * 1.3 + 0.03];
        for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, v = 1.5 + Math.random() * 5; puffs.emit(new Vector3(this.position.x + Math.sin(a) * 0.8, this.ground + 0.2, this.position.z + Math.cos(a) * 0.8), new Vector3(Math.sin(a) * v, 0.8 + Math.random() * 2.4, Math.cos(a) * v), 1.2, 0.35 + Math.random() * 0.4, 0.3, tint, 3); }
        this.onLand();
      }
    }
    this.tumble(dt);
    this.object.position.copy(this.position);
    // Never a corner under the snow.
    if (!this.falling) this.object.position.y += Math.max(0, Math.abs(this.tip.x) - 0.03) * D * 0.5 + Math.max(0, Math.abs(this.tip.y) - 0.02) * W * 0.5;
    this.object.rotation.set(this.tip.x, this.heading + (this.falling ? this.drop.velocity.y * 0.012 : -Math.max(0, 0.4 - this.settled)), this.tip.y, 'YXZ');
    this.lift = damp(this.lift, this.trunk.open ? 1 : 0, 6, dt);
    this.lid.rotation.x = -1.75 * this.lift;
    const far = eye.distanceTo(this.position), on = this.time % 0.9 < 0.16 || this.falling;
    this.object.visible = far < 260;
    this.bed.visible = far < 30;
    // Easy to find, until it has been emptied.
    this.lamp.visible = on && this.trunk.list.length > 0;
    this.lamp.scale.setScalar(Math.max(0.8, far * 0.045));
    this.object.updateMatrixWorld();
    this.trunk.update(dt);
  }
}

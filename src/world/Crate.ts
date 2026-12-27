import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Material, type Sprite } from 'three';
import { Trunk } from '../car/Trunk';
import { CONFIG } from '../config';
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
  fall(world: World, x: number, z: number, heading: number, armed: boolean): void {
    this.trunk.fill(armed, 'all');
    this.heading = heading;
    this.ground = world.heightAt(x, z) - 0.05;
    this.position.set(x, this.ground + CONFIG.drop.crateFrom, z);
    this.object.visible = this.falling = true;
  }

  save() { return this.landed || this.falling ? { x: this.position.x, z: this.position.z, heading: this.heading, trunk: this.trunk.save() } : null; }
  /** Straight onto the ground, with whatever was left in it. False if it had not been dropped yet. */
  load(s: ReturnType<Crate['save']>, world: World, armed: boolean): boolean {
    if (!s) return false;
    this.fall(world, num(s.x), num(s.z), num(s.heading), armed);
    this.position.y = this.ground; this.falling = false; this.landed = true;
    this.trunk.load({ ...s.trunk, open: false });
    return true;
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
      this.position.y -= CONFIG.drop.crateFalls * dt;
      if (this.position.y <= this.ground) {
        this.position.y = this.ground; this.falling = false; this.landed = true;
        const { r, g, b } = this.airTint, tint: [number, number, number] = [r * 1.3 + 0.03, g * 1.3 + 0.03, b * 1.3 + 0.03];
        for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, v = 1.5 + Math.random() * 4; puffs.emit(new Vector3(this.position.x + Math.sin(a) * 0.8, this.ground + 0.2, this.position.z + Math.cos(a) * 0.8), new Vector3(Math.sin(a) * v, 0.8 + Math.random() * 2.4, Math.cos(a) * v), 1.2, 0.35 + Math.random() * 0.4, 0.3, tint, 3); }
        this.onLand();
      }
    }
    const tip = this.falling ? 0.1 * Math.sin(this.time * 2.3) : 0.03;
    this.object.position.copy(this.position);
    this.object.rotation.set(tip, this.heading, this.falling ? 0.08 * Math.sin(this.time * 1.7) : -0.02, 'YXZ');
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

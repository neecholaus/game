import { AdditiveBlending, CanvasTexture, Group, PointLight, Sprite, SpriteMaterial, Vector3 } from 'three';
import { CONFIG } from '../config';
import { scrap } from '../render/scrap';
import { clamp, damp } from '../core/math';
import { createTower, TOWER, type TowerModel } from './towerModel';
import type { PartId } from './shelters/stock';
import type { WorldGen } from './WorldGen';

/** The radio tower as a thing standing in the world: what it blocks, how it looks, and its red light. */
export class Tower {
  readonly group = new Group();
  readonly at: { x: number; z: number; level: number; rotation: number };
  /** Which parts are in place, and how far it has come to life, 0 to 1. Set by the story. */
  fitted: ReadonlySet<PartId> = new Set();
  power = 0;
  private model: TowerModel | null = null;
  private beacon = glow(0xff2414);
  private light = new PointLight(0xffdca8, 0, 34, 1.5);
  private sin: number;
  private cos: number;
  private to = new Vector3();
  private lit = 0;
  private time = 0;

  constructor(gen: WorldGen) {
    this.at = gen.tower!;
    this.sin = Math.sin(this.at.rotation);
    this.cos = Math.cos(this.at.rotation);
    const l = this.toWorld(TOWER.lamp.x, TOWER.lamp.z + 0.5);
    this.light.position.set(l.x, this.at.level + TOWER.lamp.y - 0.1, l.z);
    this.group.add(this.beacon, this.light);
  }

  toWorld(x: number, z: number): { x: number; z: number } { return { x: this.at.x + x * this.cos + z * this.sin, z: this.at.z - x * this.sin + z * this.cos }; }
  toLocal(x: number, z: number): { x: number; z: number } { const dx = x - this.at.x, dz = z - this.at.z; return { x: dx * this.cos - dz * this.sin, z: dx * this.sin + dz * this.cos }; }
  distance(p: { x: number; z: number }): number { return Math.hypot(p.x - this.at.x, p.z - this.at.z); }

  /** In front of the set and facing it. */
  within(x: number, z: number, heading: number): boolean {
    const p = this.toLocal(x, z);
    return Math.hypot(p.x - TOWER.stand.x, p.z - TOWER.stand.z) < 1.15 && Math.cos(heading - this.at.rotation - Math.PI) > 0.3;
  }

  /** Push a circle out of the legs, the cabinet and the crate. */
  resolve(pos: Vector3, radius: number): void {
    if (this.distance(pos) > 6) return;
    const p = this.toLocal(pos.x, pos.z), start = { ...p };
    for (const b of SOLID) {
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      if (d > 1e-6) { p.x = cx + (dx / d) * radius; p.z = cz + (dz / d) * radius; } else p.z = b.z1 + radius;
    }
    if (p.x === start.x && p.z === start.z) return;
    const w = this.toWorld(p.x, p.z);
    pos.x = w.x;
    pos.z = w.z;
  }
  blocks(x: number, z: number, radius: number): boolean {
    const p = this.toLocal(x, z);
    return SOLID.some((b) => Math.hypot(p.x - clamp(p.x, b.x0, b.x1), p.z - clamp(p.z, b.z0, b.z1)) < radius);
  }

  dispose(): void { for (const o of [...this.group.children]) scrap(o); }

  /** `thick` is how much of the view the weather takes, 0 to 1. */
  update(eye: Vector3, night: number, thick: number, dt: number): void {
    const { height, beaconSeen } = CONFIG.tower, d = this.distance(eye);
    this.time += dt;
    if (d < 260 && !this.model) {
      this.model = createTower(height);
      this.model.object.position.set(this.at.x, this.at.level, this.at.z);
      this.model.object.rotation.y = this.at.rotation;
      this.group.add(this.model.object);
    }
    this.lit = damp(this.lit, this.power > 0 ? 1 : 0, 3, dt);
    // The lamp flickers until the set has settled.
    const steady = this.power >= 1 ? 1 : 0.82 + 0.18 * Math.sin(this.time * 31) * Math.sin(this.time * 7.3);
    this.light.intensity = 46 * this.lit * steady;
    if (this.model) {
      const { object, parts, dials, bulb } = this.model;
      object.visible = d < 260;
      for (const id of Object.keys(parts) as PartId[]) parts[id].visible = this.fitted.has(id);
      (['battery', 'fuse', 'handset'] as PartId[]).forEach((id, i) => { dials[i].emissiveIntensity = this.fitted.has('battery') && this.fitted.has(id) ? 2.5 : 0; });
      dials[3].emissiveIntensity = 2.4 * this.lit * (this.power >= 1 ? 1 : 0.3 + 0.7 * this.power);
      bulb.emissiveIntensity = 6 * this.lit * steady;
    }
    // Slow red blink. Beyond what is drawn it hangs in the right direction, the same size to the eye.
    const beat = this.time % 2.6, on = clamp(Math.min(beat * 6, (1.3 - beat) * 4)), seen = clamp((1 - d / beaconSeen) * 4) * (1 - 0.92 * thick) * (0.12 + 0.88 * night);
    this.beacon.visible = on * seen > 0.01;
    if (!this.beacon.visible) return;
    this.to.set(this.at.x, this.at.level + height + 0.4, this.at.z).sub(eye);
    const far = this.to.length(), shown = Math.min(far, 420);
    this.beacon.position.copy(eye).addScaledVector(this.to, shown / far);
    this.beacon.scale.setScalar(Math.max(1.6, shown * 0.028));
    this.beacon.material.opacity = on * seen;
  }
}

const f = TOWER.foot * 0.86 + 0.17;
const SOLID = [...[-1, 1].flatMap((x) => [-1, 1].map((z) => ({ x0: x * f - 0.18, x1: x * f + 0.18, z0: z * f - 0.18, z1: z * f + 0.18 }))), TOWER.cabinet, TOWER.crate];

/** A soft point of light that fog does not dim. */
export function glow(color: number): Sprite {
  const c = document.createElement('canvas'), n = 64;
  c.width = c.height = n;
  const g = c.getContext('2d')!, fade = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  fade.addColorStop(0, '#fff'); fade.addColorStop(0.12, 'rgba(255,255,255,0.8)'); fade.addColorStop(0.35, 'rgba(255,255,255,0.14)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, n, n);
  const m = new SpriteMaterial({ map: new CanvasTexture(c), color, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false });
  m.color.multiplyScalar(6);
  return new Sprite(m);
}

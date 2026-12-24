import { Color, Group, Matrix4, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../../config';
import { clamp, damp, lerp } from '../../core/math';
import { MOST_OPENINGS } from '../../render/shelterLight';
import { shared } from '../../render/uniforms';
import type { WorldGen } from '../WorldGen';
import { createCabin, type CabinModel } from './cabinModel';
import { ceilingAt, LAYOUTS, type Box, type Layout, type ShelterPlan } from './layout';

/** One building: turns questions about the world into its own space, and answers them there. */
export class Shelter {
  readonly layout: Layout;
  readonly floor: number;
  open = false;
  /** 0 shut, 1 wide open. */
  swing = 0;
  /** How well its stove burns. */
  warmth = 0;
  model: CabinModel | null = null;
  private sin: number;
  private cos: number;
  private walls: Box[] = [];
  private leaf: Box;

  constructor(readonly plan: ShelterPlan) {
    const l = (this.layout = LAYOUTS[plan.kind]);
    this.floor = plan.level + l.step;
    this.sin = Math.sin(plan.rotation);
    this.cos = Math.cos(plan.rotation);
    const t = l.wallThick / 2 + 0.01, X = l.halfX + t, Z = l.halfZ + t, a = l.door.along - l.door.width / 2 + 0.07, b = l.door.along + l.door.width / 2 - 0.07;
    this.walls = [
      { x0: -X, x1: a, z0: l.halfZ - t, z1: Z }, { x0: b, x1: X, z0: l.halfZ - t, z1: Z },
      { x0: -X, x1: X, z0: -Z, z1: -l.halfZ + t },
      { x0: -X, x1: -l.halfX + t, z0: -Z, z1: Z }, { x0: l.halfX - t, x1: X, z0: -Z, z1: Z },
    ];
    this.leaf = { x0: a, x1: b, z0: l.halfZ - 0.05, z1: l.halfZ + 0.05 };
  }

  toLocal(x: number, z: number): { x: number; z: number } {
    const dx = x - this.plan.x, dz = z - this.plan.z;
    return { x: dx * this.cos - dz * this.sin, z: dx * this.sin + dz * this.cos };
  }
  toWorld(x: number, z: number): { x: number; z: number } {
    return { x: this.plan.x + x * this.cos + z * this.sin, z: this.plan.z - x * this.sin + z * this.cos };
  }

  /** Under its roof and between its walls. */
  contains(x: number, z: number): boolean {
    const p = this.toLocal(x, z);
    return Math.abs(p.x) < this.layout.halfX && Math.abs(p.z) < this.layout.halfZ;
  }

  /** Height to stand at, or null where the ground itself is underfoot. */
  floorAt(x: number, z: number): number | null {
    const l = this.layout, p = this.toLocal(x, z), t = l.wallThick / 2;
    if (Math.abs(p.x) < l.halfX + t && Math.abs(p.z) < l.halfZ + t) return this.floor;
    // Up over the doorstep.
    const out = p.z - l.halfZ - t;
    if (out < 0 || out > 0.7 || Math.abs(p.x - l.door.along) > 0.63) return null;
    return lerp(this.floor, this.plan.level, clamp((out - 0.15) / 0.55));
  }

  /** Push a circle out of the walls, the furniture and the door if it is shut. */
  resolve(pos: Vector3, radius: number): boolean {
    const p = this.toLocal(pos.x, pos.z), start = { ...p };
    for (const b of this.solids()) {
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d >= radius) continue;
      if (d > 1e-6) { p.x = cx + (dx / d) * radius; p.z = cz + (dz / d) * radius; continue; }
      // Right inside it: out by the shortest way.
      const ways = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], best = ways.indexOf(Math.min(...ways));
      if (best === 0) p.x = b.x0 - radius; else if (best === 1) p.x = b.x1 + radius; else if (best === 2) p.z = b.z0 - radius; else p.z = b.z1 + radius;
    }
    if (p.x === start.x && p.z === start.z) return false;
    const w = this.toWorld(p.x, p.z);
    pos.x = w.x;
    pos.z = w.z;
    return true;
  }

  blocks(x: number, z: number, radius: number): boolean {
    const p = this.toLocal(x, z);
    return this.solids().some((b) => Math.hypot(p.x - clamp(p.x, b.x0, b.x1), p.z - clamp(p.z, b.z0, b.z1)) < radius);
  }

  /** Whether a pellet stops here: in a log, a shut door, a table or the roof. Windows let it by. */
  stops(at: Vector3): boolean {
    const l = this.layout, p = this.toLocal(at.x, at.z), y = at.y - this.floor;
    const top = ceilingAt(l, Math.min(l.halfZ, Math.abs(p.z)));
    if (Math.abs(p.x) < l.halfX + l.eaves && Math.abs(p.z) < l.halfZ + l.eaves && y > ceilingAt(l, p.z) && y < ceilingAt(l, p.z) + 0.3) return true;
    if (y > top) return false;
    const inside = (b: Box) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;
    if (this.layout.furniture.some((b) => y < 0.8 && inside(b))) return true;
    if (!this.open && y < l.door.height && inside(this.leaf)) return true;
    if (!this.walls.some(inside)) return false;
    return !l.windows.some((o) => {
      const along = o.wall === 'front' || o.wall === 'back' ? p.x : p.z, far = o.wall === 'front' ? p.z > 0 : o.wall === 'back' ? p.z < 0 : o.wall === 'left' ? p.x < 0 : p.x > 0;
      const thisWall = o.wall === 'front' || o.wall === 'back' ? Math.abs(p.z) > l.halfZ - 0.2 : Math.abs(p.x) > l.halfX - 0.2;
      return thisWall && far && Math.abs(along - o.along) < o.width / 2 && y > o.bottom && y < o.bottom + o.height;
    });
  }

  /** Whether the camera may be here: clear of walls, roof and a shut door. */
  clearFor(at: Vector3, margin: number): boolean {
    const l = this.layout, p = this.toLocal(at.x, at.z), y = at.y - this.floor;
    if (Math.abs(p.z) < l.halfZ + l.eaves && Math.abs(p.x) < l.halfX + l.eaves && y > ceilingAt(l, p.z) - margin - 0.1) return false;
    const reach = (b: Box) => p.x > b.x0 - margin && p.x < b.x1 + margin && p.z > b.z0 - margin && p.z < b.z1 + margin;
    if (this.walls.some(reach)) return false;
    // The frame over the doorway, and the door in it.
    return !reach(this.leaf) || (this.swing > 0.6 && y < l.door.height - margin);
  }

  /** Whether a spot is anywhere in the building, roof and all. */
  fills(at: Vector3, margin: number): boolean {
    const l = this.layout, p = this.toLocal(at.x, at.z);
    return Math.abs(p.x) < l.halfX + margin && Math.abs(p.z) < l.halfZ + margin && at.y - this.floor < ceilingAt(l, p.z) + 0.4 + margin;
  }

  /** Close enough to the door to use it. */
  atDoor(x: number, z: number, heading: number): boolean {
    const l = this.layout, p = this.toLocal(x, z), dx = l.door.along - p.x, dz = l.halfZ - p.z;
    if (Math.hypot(dx, dz) > 1.6) return false;
    const w = Math.sin(heading - this.plan.rotation) * dx + Math.cos(heading - this.plan.rotation) * dz;
    return w > 0.25 * Math.hypot(dx, dz);
  }

  /** Someone standing in the way keeps it from shutting. */
  doorwayBlocked(x: number, z: number): boolean {
    const p = this.toLocal(x, z), b = this.leaf;
    return Math.hypot(p.x - clamp(p.x, b.x0, b.x1), p.z - clamp(p.z, b.z0, b.z1)) < CONFIG.player.radius + 0.05;
  }

  private solids(): Box[] { return this.open ? [...this.walls, ...this.layout.furniture] : [...this.walls, ...this.layout.furniture, this.leaf]; }
}

/** Every shelter in the world. Only those close enough to see are built. */
export class Shelters {
  readonly group = new Group();
  readonly list: Shelter[];
  private lens = new Vector3();
  private matrix = new Matrix4();

  constructor(gen: WorldGen) { this.list = gen.shelters.map((p) => new Shelter(p)); }

  /** The one whose surroundings include this spot, if any. */
  near(x: number, z: number, reach = 7): Shelter | null {
    return this.list.find((s) => Math.abs(s.plan.x - x) < reach && Math.abs(s.plan.z - z) < reach) ?? null;
  }
  /** The one you would be inside here, if any. */
  at(x: number, z: number): Shelter | null {
    const s = this.near(x, z);
    return s?.contains(x, z) ? s : null;
  }

  /** Which doors stand open. */
  save(): boolean[] { return this.list.map((s) => s.open); }
  load(saved: boolean[]): void { this.list.forEach((s, i) => { s.open = saved[i] === true; s.swing = s.open ? 1 : 0; }); }

  update(x: number, z: number, dt: number): void {
    for (const s of this.list) {
      const { plan } = s, visible = Math.hypot(plan.x - x, plan.z - z) < CONFIG.shelters.seenFrom;
      if (visible && !s.model) {
        s.model = createCabin(s.layout);
        s.model.object.position.set(plan.x, s.floor, plan.z);
        s.model.object.rotation.y = plan.rotation;
        this.group.add(s.model.object);
      }
      if (s.model) s.model.object.visible = visible;
      s.swing = damp(s.swing, s.open ? 1 : 0, 4.5, dt);
      if (s.model) s.model.door.rotation.y = s.swing * 1.9;
    }
  }

  /** Tell every lit surface about the nearest shelter. Call once the camera has moved. */
  light(camera: PerspectiveCamera, air: Color): void {
    this.lens.setFromMatrixPosition(camera.matrixWorld);
    let best: Shelter | null = null, bestD = 90;
    for (const s of this.list) {
      const d = Math.hypot(s.plan.x - this.lens.x, s.plan.z - this.lens.z);
      if (s.model && d < bestD) { bestD = d; best = s; }
    }
    if (!best) { shared.uShelterSize.value.set(0, 0, 0, 0); shared.uLensInside.value = 0; return; }
    const l = best.layout, object = best.model!.object;
    object.updateMatrixWorld();
    shared.uShelterFromWorld.value.copy(object.matrixWorld).invert();
    shared.uShelterFromView.value.multiplyMatrices(shared.uShelterFromWorld.value, this.matrix.copy(camera.matrixWorld));
    shared.uShelterSize.value.set(l.halfX, l.halfZ, l.wallTop, l.rise);
    const openings = [l.door, ...l.windows];
    for (let i = 0; i < MOST_OPENINGS; i++) {
      const o = openings[i], size = shared.uOpeningSizes.value[i];
      if (!o) { size.set(0, 0, 0, 0); continue; }
      const y = o.bottom + o.height / 2, ends = o.wall === 'front' || o.wall === 'back', far = o.wall === 'front' || o.wall === 'right' ? 1 : -1;
      shared.uOpenings.value[i].set(ends ? o.along : far * l.halfX, y, ends ? far * l.halfZ : o.along, ends ? 1 : 0);
      size.set(o.width / 2, o.height / 2, o === l.door ? best.swing : 0.85, 0);
    }
    shared.uLensInside.value = best.contains(this.lens.x, this.lens.z) && this.lens.y - best.floor < l.wallTop + l.rise ? 1 : 0;
    shared.uShelterGlow.value = best.warmth * 0.9;
    const { uAir, uGlow } = best.model!.glass.uniforms;
    (uAir.value as Color).copy(air);
    // Only seen from the dark outside.
    uGlow.value = shared.uLensInside.value ? 0 : best.warmth * clamp(1 - (air.r + air.g + air.b) * 0.8, 0.1, 1) * 0.8;
  }

  dispose(): void { this.group.clear(); }
}

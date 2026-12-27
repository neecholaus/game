import { Color, Group, Matrix4, Vector3, type PerspectiveCamera } from 'three';
import { scrap } from '../../render/scrap';
import { CONFIG } from '../../config';
import { clamp, damp, lerp } from '../../core/math';
import { MOST_OPENINGS } from '../../render/shelterLight';
import { shared } from '../../render/uniforms';
import { num } from '../../game/Save';
import { stockShelters, type Stock } from './stock';
import type { WorldGen } from '../WorldGen';
import { createCabin, type CabinModel } from './cabinModel';
import { ceilingAt, LAYOUTS, PAINTS, type Box, type Layout, type Opening, type ShelterPlan } from './layout';

/** What stands between someone outside and a way in: a door or a pane, and any boards nailed over it. */
export class Barrier {
  /** 1 sound, 0 broken through. */
  body = 1;
  /** Boards nailed across, up to CONFIG.home.mostBoards. A part of one is a board coming loose. */
  boards = 0;
  constructor(readonly opening: Opening) {}
  get isDoor(): boolean { return this.opening.bottom === 0; }
  get broken(): boolean { return this.body <= 0 && this.boards <= 0; }
  /** Returns true if that was what broke it. */
  hit(force: number): boolean {
    if (this.broken) return false;
    if (this.boards > 0) this.boards = Math.max(0, this.boards - force / CONFIG.home.boardStrength);
    else this.body = Math.max(0, this.body - force / (this.isDoor ? CONFIG.home.doorStrength : CONFIG.home.glassStrength));
    return this.broken;
  }
}

/** Anywhere the dead have to break into to reach somebody. */
export interface Den { readonly open: boolean; readonly door: Barrier; readonly barriers: readonly Barrier[]; readonly floor: number; beside(o: Opening, out: number): { x: number; z: number } }

/** One building: turns questions about the world into its own space, and answers them there. */
export class Shelter implements Den {
  readonly layout: Layout;
  readonly floor: number;
  /** The door first, then each window. */
  readonly barriers: Barrier[];
  private ajar = false;
  get door(): Barrier { return this.barriers[0]; }
  /** Nothing holds a broken door shut. */
  get open(): boolean { return this.layout.doorless === true || this.ajar || this.door.broken; }
  set open(open: boolean) { this.ajar = open; }
  /** 0 shut, 1 wide open. */
  swing = 0;
  /** How well its stove burns. */
  warmth = 0;
  model: CabinModel | null = null;
  /** The chest's lid, 0 shut to 1 open. */
  lid = 0;
  chestOpen = false;
  private sin: number;
  private cos: number;
  private walls: Box[] = [];
  private leaf: Box;

  constructor(readonly plan: ShelterPlan, /** Who lives here and what is in it. */ readonly stock: Stock, layout: Layout = LAYOUTS[plan.kind]) {
    const l = (this.layout = layout);
    this.floor = plan.level + l.step;
    this.barriers = [l.door, ...l.windows].map((o) => new Barrier(o));
    if (l.doorless) this.door.body = 0;
    this.barriers.forEach((b, i) => { if (i && (l.unglazed || stock.broken.includes(i - 1))) b.body = 0; });
    this.ajar = stock.ajar;
    this.swing = this.open ? 1 : 0;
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
    return !l.windows.some((o, i) => {
      if (this.barriers[i + 1].boards > 1) return false;
      const along = o.wall === 'front' || o.wall === 'back' ? p.x : p.z, far = o.wall === 'front' ? p.z > 0 : o.wall === 'back' ? p.z < 0 : o.wall === 'left' ? p.x < 0 : p.x > 0;
      const thisWall = o.wall === 'front' || o.wall === 'back' ? Math.abs(p.z) > l.halfZ - 0.2 : Math.abs(p.x) > l.halfX - 0.2;
      return thisWall && far && Math.abs(along - o.along) < o.width / 2 && y > o.bottom && y < o.bottom + o.height;
    });
  }

  /** The first whole pane something flying from one point to another goes through, and where. */
  paneBetween(from: Vector3, to: Vector3): { barrier: Barrier; at: Vector3 } | null {
    const l = this.layout, a = this.toLocal(from.x, from.z), b = this.toLocal(to.x, to.z);
    let best: { barrier: Barrier; at: Vector3 } | null = null, least = 1;
    l.windows.forEach((o, i) => {
      const barrier = this.barriers[i + 1], long = o.wall === 'front' || o.wall === 'back';
      if (barrier.body <= 0 || barrier.boards > 1) return;
      const wall = o.wall === 'front' ? l.halfZ : o.wall === 'back' ? -l.halfZ : o.wall === 'left' ? -l.halfX : l.halfX;
      const u = long ? a.z : a.x, v = long ? b.z : b.x, t = (wall - u) / (v - u);
      if (!(t > 0 && t < least)) return;
      const at = from.clone().lerp(to, t), p = this.toLocal(at.x, at.z), y = at.y - this.floor;
      if (Math.abs((long ? p.x : p.z) - o.along) < o.width / 2 && y > o.bottom && y < o.bottom + o.height) { least = t; best = { barrier, at }; }
    });
    return best;
  }

  /** The shut door or boarded window a shot has just gone into, if that is what it met. */
  barrierAt(at: Vector3): Barrier | null {
    const l = this.layout, p = this.toLocal(at.x, at.z), y = at.y - this.floor;
    return this.barriers.find(({ opening: o }) => {
      const long = o.wall === 'front' || o.wall === 'back', wall = o.wall === 'front' ? l.halfZ : o.wall === 'back' ? -l.halfZ : o.wall === 'left' ? -l.halfX : l.halfX;
      return Math.abs((long ? p.z : p.x) - wall) < 0.25 && Math.abs((long ? p.x : p.z) - o.along) < o.width / 2 && y > o.bottom - 0.05 && y < o.bottom + o.height;
    }) ?? null;
  }

  /** A place beside a way in: `out` metres outside the wall, or inside if negative. */
  beside(o: Opening, out: number): { x: number; z: number } {
    const l = this.layout;
    return o.wall === 'front' ? this.toWorld(o.along, l.halfZ + out) : o.wall === 'back' ? this.toWorld(o.along, -l.halfZ - out) : o.wall === 'left' ? this.toWorld(-l.halfX - out, o.along) : this.toWorld(l.halfX + out, o.along);
  }

  /** The next place to walk to on the way from one spot to another: round the walls, and in or out by the door. */
  way(from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number } {
    const l = this.layout, p = this.toLocal(from.x, from.z), q = this.toLocal(to.x, to.z), along = l.door.along, edge = l.halfZ + l.wallThick / 2;
    const within = (a: { x: number; z: number }) => Math.abs(a.x) < l.halfX + 0.1 && Math.abs(a.z) < edge;
    const inside = within(p), there = within(q);
    if (inside && there) return to;
    const lined = Math.abs(p.x - along) < 0.32;
    if (inside) return lined || p.z > l.halfZ - 0.25 ? this.toWorld(along, edge + 0.9) : this.toWorld(along, l.halfZ - 0.55);
    if (there && lined && p.z > 0 && p.z < edge + 1.2) return this.toWorld(along, l.halfZ - 0.7);
    // Still in the doorway: clear of it before turning, or the frame turns him back in.
    if (!there && !l.doorless && Math.abs(p.x - along) < l.door.width / 2 && p.z >= edge && p.z < edge + 0.6 && q.z < edge + 0.6) return this.toWorld(along, edge + 0.95);
    // Outside: straight there unless the building is in the way.
    const X = l.halfX + 0.3, Z = l.halfZ + 0.3;
    let goal = there ? { x: along, z: edge + 0.85 } : q;
    if (!there && Math.abs(q.x) < X && Math.abs(q.z) < Z) {
      // Somewhere right against the building, or in the doorway: as near as the walls let anyone walk.
      if (q.z > 0 && Math.abs(q.x - along) < l.door.width / 2) { if (lined && p.z > 0 && p.z < edge + 1.2) return to; goal = { x: along, z: edge + 0.85 }; }
      else goal = X - Math.abs(q.x) < Z - Math.abs(q.z) ? { x: Math.sign(q.x) * (X + 0.02), z: q.z } : { x: q.x, z: Math.sign(q.z) * (Z + 0.02) };
    }
    const crosses = (a: { x: number; z: number }, b: { x: number; z: number }) => {
      let t0 = 0, t1 = 1;
      for (const [s, d, m] of [[a.x, b.x - a.x, X], [a.z, b.z - a.z, Z]]) {
        if (Math.abs(d) < 1e-6) { if (Math.abs(s) >= m) return false; continue; }
        const u = (-m - s) / d, w = (m - s) / d;
        t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
      }
      return t1 - t0 > 0.02;
    };
    if (!crosses(p, goal)) return this.toWorld(goal.x, goal.z);
    let best = goal, least = Infinity;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = { x: sx * (X + 0.55), z: sz * (Z + 0.55) }, near = Math.hypot(c.x - p.x, c.z - p.z);
      if (near < 0.3) continue;
      const cost = near + Math.hypot(c.x - goal.x, c.z - goal.z) + (crosses(p, c) ? 40 : 0) + (crosses(c, goal) ? 8 : 0);
      if (cost < least) { least = cost; best = c; }
    }
    return this.toWorld(best.x, best.z);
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

  /** The door or window within arm's reach from inside, and faced. */
  barrierBy(x: number, z: number, heading: number): Barrier | null {
    if (!this.contains(x, z)) return null;
    let best: Barrier | null = null, least = 1.15;
    for (const b of this.barriers) {
      const at = this.beside(b.opening, -0.2), dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz);
      if (d < least && (d < 0.35 || (Math.sin(heading) * dx + Math.cos(heading) * dz) / d > 0.35)) { least = d; best = b; }
    }
    return best;
  }

  /** Close to something in here: the bunk or the chest. */
  by(what: 'bunk' | 'chest', x: number, z: number): boolean {
    const p = this.toLocal(x, z), l = this.layout, c = l.places.chest;
    if (!this.contains(x, z)) return false;
    if (what === 'chest') return c !== undefined && Math.hypot(p.x - c.x, p.z - c.z) < 1.2;
    const b = l.bunk;
    return b !== null && Math.hypot(p.x - clamp(p.x, b.x0, b.x1), p.z - clamp(p.z, b.z0, b.z1)) < 0.75;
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

  constructor(gen: WorldGen) { const stocks = stockShelters(gen); this.list = gen.shelters.map((p, i) => {
    const layout: Layout = LAYOUTS[p.kind];
    // Neighbours in the list are never the same colour. The village has its own.
    return new Shelter(p, stocks[i], p.village ? layout : { ...layout, paint: PAINTS[(i * 3 + gen.seed) % PAINTS.length] });
  }); }

  /** Put one up after the rest, somewhere nothing has been built yet. */
  add(plan: ShelterPlan, stock: Stock): Shelter { const s = new Shelter(plan, stock); this.list.push(s); return s; }

  /** The one whose surroundings include this spot, if any. */
  near(x: number, z: number, reach = 7): Shelter | null {
    return this.list.find((s) => Math.abs(s.plan.x - x) < reach && Math.abs(s.plan.z - z) < reach) ?? null;
  }
  /** The one you would be inside here, if any. */
  at(x: number, z: number): Shelter | null {
    const s = this.near(x, z);
    return s?.contains(x, z) ? s : null;
  }

  /** Walk from here towards there without going through any walls. */
  way(from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number } {
    const s = this.near(from.x, from.z, 12) ?? this.near(to.x, to.z, 7);
    return s ? s.way(from, to) : to;
  }

  /** Which doors stand open, and what has been broken or boarded. */
  save() { return this.list.map((s) => ({ open: s.open, barriers: s.barriers.map((b) => [b.body, b.boards]) })); }
  load(saved: ReturnType<Shelters['save']>): void {
    this.list.forEach((s, i) => {
      const was = saved[i];
      if (!was) return;
      s.open = was.open === true;
      s.barriers.forEach((b, k) => { const [body, boards] = was.barriers[k] ?? [1, 0]; b.body = num(body); b.boards = num(boards); });
      s.swing = s.open ? 1 : 0;
    });
  }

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
      if (s.model) {
        const { door, panes, boards, lid } = s.model;
        s.lid = damp(s.lid, s.chestOpen ? 1 : 0, 7, dt);
        if (lid) lid.rotation.x = -1.25 * s.lid;
        const gone = s.door.body <= 0;
        door.rotation.set(gone ? 0.1 : 0, gone ? 1.35 : s.swing * 1.9, gone ? -0.09 : 0);
        panes.forEach((pane, i) => { pane.visible = s.barriers[i + 1].body > 0; });
        boards.forEach((row, i) => row.forEach((b, k) => { b.visible = k < Math.ceil(s.barriers[i].boards); }));
      }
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

  dispose(): void { for (const o of [...this.group.children]) scrap(o); }
}

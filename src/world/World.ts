import { Frustum, Group, Matrix4, Mesh, PlaneGeometry, type Material, type Object3D, type PerspectiveCamera, type Vector3 } from 'three';
import { CONFIG } from '../config';
import { buildChunk, type Chunk } from './Chunk';
import { describeGround, type Ground, type Site } from './biomes';
import { Vista } from './Vista';
import { PROPS, type PropKind } from './props/catalog';
import { clamp } from '../core/math';
import { shared } from '../render/uniforms';
import { PropRenderer, STRAY, type Mover } from './props/PropRenderer';
import { createSeaMaterial } from './seaMaterial';
import { createTerrainMaterial } from './terrainMaterial';
import { Shelters } from './shelters/Shelters';
import { Tower } from './Tower';
import { closestOn, type PropInstance } from './scatter';
import { lens } from '../people/person';
import type { WorldGen } from './WorldGen';

const SIZE = CONFIG.world.chunkSize;

/** What the player has changed in one chunk, kept while it is unloaded. */
interface Edits { gone: Set<string>; added: PropInstance[] }

export type SavedEdits = [key: string, gone: string[], added: PropInstance[]][];

const nameOf = (p: PropInstance) => `${p.kind}:${p.x.toFixed(3)}:${p.z.toFixed(3)}`;

/** Streams chunks around the player and answers questions about the ground. */
/** Round a spot, and the spot itself. */
const AROUND = [[0, 0], [1, 0], [-0.5, 0.87], [-0.5, -0.87]] as const;

export class World {
  readonly group = new Group();
  readonly shelters: Shelters;
  readonly tower: Tower;
  private chunks = new Map<string, Chunk>();
  private material: Material = createTerrainMaterial();
  private props: PropRenderer;
  private sea: Mesh;
  readonly vista: Vista;
  private centre = '';
  private building: { key: string; work: ReturnType<typeof buildChunk> } | null = null;
  /** Things put down so recently that the player may still be standing in them. */
  private fresh = new WeakSet<PropInstance>();
  private edits = new Map<string, Edits>();
  private drawn = '';
  private frustum = new Frustum();
  private view = new Matrix4();

  /** Whether all the land in reach is there. */
  filled = false;

  constructor(readonly gen: WorldGen) {
    this.props = new PropRenderer(gen.seed);
    this.shelters = new Shelters(gen);
    this.tower = new Tower(gen);
    this.sea = new Mesh(
      new PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2),
      createSeaMaterial(),
    );
    this.sea.position.y = -0.35;
    this.vista = new Vista(gen);
    this.group.add(this.vista.group, this.props.group, this.sea, this.shelters.group, this.tower.group);
  }

  /** Call every frame. Builds missing chunks nearest first, spending about `budget` milliseconds. */
  update(x: number, z: number, budget = CONFIG.world.buildBudget): void {
    const cx = Math.floor(x / SIZE), cz = Math.floor(z / SIZE);
    const { viewRadius, detailRadius } = CONFIG.world;
    let changed = this.centre !== `${cx},${cz}`;
    this.centre = `${cx},${cz}`;
    this.sea.position.x = x;
    this.sea.position.z = z;

    if (changed) {
      for (const [key, c] of this.chunks) {
        if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) <= viewRadius + 1) continue;
        this.group.remove(c.mesh);
        c.dispose();
        this.chunks.delete(key);
      }
    }

    const missing: [number, number, number][] = [];
    for (let j = -viewRadius; j <= viewRadius; j++) {
      for (let i = -viewRadius; i <= viewRadius; i++) {
        if (!this.chunks.has(`${cx + i},${cz + j}`)) missing.push([cx + i, cz + j, i * i + j * j]);
      }
    }
    this.filled = missing.length === 0;
    missing.sort((a, b) => a[2] - b[2]);
    const deadline = performance.now() + budget;
    for (const [i, j] of missing) {
      const key = `${i},${j}`;
      if (this.building?.key !== key) this.building = { key, work: buildChunk(this.gen, i, j, this.material) };
      let step = this.building.work.next();
      while (!step.done && performance.now() < deadline) step = this.building.work.next();
      if (!step.done) break;
      this.building = null;
      const chunk = step.value;
      chunk.mesh.renderOrder = 1; // the costliest surface goes after the props that hide it
      this.restore(chunk);
      this.chunks.set(`${i},${j}`, chunk);
      this.group.add(chunk.mesh);
      changed = true;
      if (performance.now() >= deadline) break;
    }

    if (!changed) return;
    for (const c of this.chunks.values()) {
      c.ring = Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz));
      c.far = c.ring > detailRadius;
      c.mesh.castShadow = !c.far;
      c.simplify(c.far);
    }
  }

  /** Send only the chunks in view to the renderer. Call after the camera has moved. */
  cull(camera: PerspectiveCamera): void {
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // Close chunks always count, because their shadows can fall into view from behind.
    const seen = [...this.chunks.values()].filter((c) => !c.far || this.frustum.intersectsSphere(c.bounds));
    // What is close is drawn in full. A narrower view brings things closer, over a moment and not at once.
    const { x, z } = this.sea.position, wanted = lens.zoom > 1.8 ? 2.5 : 1, now = shared.uTime.value;
    this.closer += clamp(wanted - this.closer, -4 * clamp(now - this.looked, 0, 0.1), 4 * clamp(now - this.looked, 0, 0.1));
    this.looked = now;
    shared.uDetail.value.set(x, z, 1 / this.closer);
    const reach: [number, number] = [Math.min(this.closer, wanted), Math.max(this.closer, wanted)], key = `${wanted},${this.closer === wanted}`;
    if (Math.hypot(x - this.filledAt.x, z - this.filledAt.z) > STRAY * 0.9) this.filledAt = { x, z };
    const drawn = `${this.filledAt.x},${this.filledAt.z},${key} ${seen.map((c) => `${c.cx},${c.cz},${c.version}`).join(' ')}`;
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    this.props.rebuild(seen, this.filledAt.x, this.filledAt.z, reach);
  }
  /** How many times nearer things count as being, when last it was looked at, and where he was when they were last sorted. */
  private closer = 1;
  private looked = 0;
  private filledAt = { x: Infinity, z: Infinity };

  /** Put a prop into the world for good. */
  add(p: PropInstance): void {
    this.editsAt(p).added.push(p);
    this.fresh.add(p);
    this.chunkAt(p.x, p.z)?.add(p);
  }

  remove(p: PropInstance): void {
    const edits = this.editsAt(p);
    const at = edits.added.indexOf(p);
    if (at >= 0) edits.added.splice(at, 1); else edits.gone.add(nameOf(p));
    this.chunkAt(p.x, p.z)?.remove((other) => other === p);
  }

  /** A single free-moving copy of a prop model, optionally cut off below a height. */
  /** Height of a prop's own surface at (x, z), or -Infinity beside it. */
  topOf(p: PropInstance, x: number, z: number): number { return this.props.topOf(p, x, z); }
  samples(): Object3D[] { return this.props.samples(); }
  mover(kind: PropKind, variant: number, cut = 0): Mover { return this.props.mover(kind, variant, cut); }

  /** The nearest spot to (x, z) where something of this size does not overlap a solid prop. */
  freeSpot(x: number, z: number, radius: number): { x: number; z: number } {
    for (let i = 0; i < 24; i++) {
      const d = 0.09 * i, a = i * 2.4;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const blocked = this.propsNear(px, pz, 3).some((p) => {
        if (p.radius === 0) return false;
        const c = closestOn(p, px, pz);
        return Math.hypot(c.x - px, c.z - pz) < p.radius + radius;
      });
      if (!blocked && !this.shelters.near(px, pz)?.blocks(px, pz, radius) && !this.tower.blocks(px, pz, radius)) return { x: px, z: pz };
    }
    return { x, z };
  }

  heightAt(x: number, z: number): number {
    const floor = this.shelters.near(x, z)?.floorAt(x, z);
    if (floor != null) return floor;
    return this.chunkAt(x, z)?.heightAt(x, z) ?? this.gen.sample(x, z).height;
  }

  /** Everything gameplay might want to know about a spot. */
  siteAt(x: number, z: number): Site & Ground & { indoors: boolean } {
    const e = 0.8;
    const slope = Math.hypot(this.heightAt(x + e, z) - this.heightAt(x - e, z), this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    const site = { ...this.gen.sample(x, z), height: this.heightAt(x, z), slope: this.shelters.near(x, z) ? Math.min(slope, 0.3) : slope };
    const ground = describeGround(site);
    // Swept boards.
    const indoors = this.shelters.near(x, z)?.floorAt(x, z) != null;
    if (indoors) Object.assign(ground, { snowDepth: 0, rock: 0, bare: 0 });
    return { ...site, ...ground, indoors };
  }

  /** Push a circle out of any solid props it overlaps. */
  /** `player` lets them step clear of anything that has just landed on them, instead of being shoved out. */
  resolveCollisions(pos: Vector3, radius: number, player = false): void {
    for (const chunk of this.chunksNear(pos.x, pos.z, 5)) {
      for (const p of chunk.solids) {
        const c = closestOn(p, pos.x, pos.z);
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const min = p.radius + radius;
        const d2 = dx * dx + dz * dz;
        const clear = d2 >= min * min;
        if (player && this.fresh.has(p)) {
          if (clear) this.fresh.delete(p);
          continue;
        }
        if (clear || d2 === 0) continue;
        // Rock standing against a cliff is no wall to anyone up on top of it.
        if (p.kind === 'crag' && this.heightAt(pos.x, pos.z) > p.y + 1.6) continue;
        const d = Math.sqrt(d2);
        pos.x = c.x + (dx / d) * min;
        pos.z = c.z + (dz / d) * min;
      }
    }
    this.shelters.near(pos.x, pos.z)?.resolve(pos, radius);
    this.tower.resolve(pos, radius);
  }

  /** As `resolveCollisions`, for part of a falling body: it goes over low things, and can lie on them. `not` are things it is past being stopped by. */
  resolveBody(p: Vector3, radius: number, not?: Set<PropInstance>): void {
    // Going over a cliff it falls clear of the rock, and never hangs up on it.
    const over = this.gen.crags?.face(p.x, p.z);
    if (over) { p.x -= over.ux * 0.001; p.z -= over.uz * 0.001; }
    for (const chunk of this.chunksNear(p.x, p.z, 4)) for (const s of chunk.solids) {
      if (not?.has(s)) continue;
      const c = closestOn(s, p.x, p.z), dx = p.x - c.x, dz = p.z - c.z, min = s.radius + radius, d = Math.hypot(dx, dz);
      if (d >= min || d === 0 || (s.kind === 'crag' && (over || this.heightAt(p.x, p.z) > s.y + 1.6))) continue;
      const low = PROPS[s.kind].vault ?? PROPS[s.kind].height, top = low === undefined ? Infinity : this.heightAt(s.x, s.z) + low * s.scale * (s.stretch?.[1] ?? 1) + radius;
      if (p.y >= top) continue;
      if (top - p.y < 0.22) p.y = top; else { p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min; }
    }
    this.shelters.near(p.x, p.z)?.resolve(p, radius);
    this.tower.resolve(p, radius);
  }

  /** Great boulders, cliff rock and wrecks around a place: whatever is too big to be looked through. Gives what asks if one of them fills a spot. */
  massesNear(x: number, z: number, reach: number): ((at: Vector3, margin: number) => boolean) | null {
    const near: { p: PropInstance; top: number }[] = [];
    for (const chunk of this.chunksNear(x, z, reach)) for (const p of chunk.solids) {
      const { height } = PROPS[p.kind];
      if (p.radius < 0.65 || !height || height * p.scale < 1.2 || Math.hypot(p.x - x, p.z - z) > reach + p.radius * 2) continue;
      near.push({ p, top: p.y + height * p.scale * (p.stretch?.[1] ?? 1) });
    }
    if (!near.length) return null;
    return (at, margin) => near.some(({ p, top }) => {
      if (at.y > top + margin) return false;
      // Cliff rock is far wider than what stops him walking through it, and all corners: go by the rock itself.
      if (p.kind === 'crag') return Math.hypot(at.x - p.x, at.z - p.z) < 2.6 * p.scale + margin && AROUND.some(([x, z]) => this.topOf(p, at.x + x * margin, at.z + z * margin) > at.y - 0.05);
      const c = closestOn(p, at.x, at.z);
      return Math.hypot(at.x - c.x, at.z - c.z) < p.radius * 0.92 + margin;
    });
  }

  /** Every prop whose centre lies within `reach`. */
  propsNear(x: number, z: number, reach: number): PropInstance[] {
    const out: PropInstance[] = [];
    for (const chunk of this.chunksNear(x, z, reach)) {
      for (const p of chunk.props) if (Math.hypot(p.x - x, p.z - z) < reach) out.push(p);
    }
    return out;
  }

  /** Everything changed so far. `also` are things still in the air, `not` are looked after by someone else. */
  save(also: PropInstance[] = [], not: Set<PropInstance> = new Set()): SavedEdits {
    const out: SavedEdits = [...this.edits].map(([key, e]) => [key, [...e.gone], e.added.filter((p) => !not.has(p))]);
    for (const p of also) out.push([`${Math.floor(p.x / SIZE)},${Math.floor(p.z / SIZE)}`, [], [p]]);
    return out;
  }
  /** Only for a new world, before any land is built. */
  load(saved: SavedEdits): void {
    for (const [key, gone, added] of saved) {
      const e = this.edits.get(key) ?? { gone: new Set<string>(), added: [] };
      gone.forEach((name) => e.gone.add(name));
      e.added.push(...added.filter((p) => p.kind in PROPS));
      this.edits.set(key, e);
    }
  }

  dispose(): void {
    this.shelters.dispose();
    this.tower.dispose();
    this.vista.dispose();
    for (const c of this.chunks.values()) c.dispose();
    this.props.dispose();
    this.material.dispose();
    this.sea.geometry.dispose();
    (this.sea.material as Material).dispose();
  }

  private editsAt(p: { x: number; z: number }): Edits {
    const key = `${Math.floor(p.x / SIZE)},${Math.floor(p.z / SIZE)}`;
    let edits = this.edits.get(key);
    if (!edits) this.edits.set(key, (edits = { gone: new Set(), added: [] }));
    return edits;
  }

  private restore(chunk: Chunk): void {
    const edits = this.edits.get(`${chunk.cx},${chunk.cz}`);
    if (!edits) return;
    if (edits.gone.size) chunk.remove((p) => edits.gone.has(nameOf(p)));
    for (const p of edits.added) chunk.add(p);
  }

  private chunksNear(x: number, z: number, reach: number): Set<Chunk> {
    const seen = new Set<Chunk>();
    // Every square the reach touches, those in the middle included.
    for (let j = Math.floor((z - reach) / SIZE); j <= Math.floor((z + reach) / SIZE); j++) {
      for (let i = Math.floor((x - reach) / SIZE); i <= Math.floor((x + reach) / SIZE); i++) {
        const chunk = this.chunks.get(`${i},${j}`);
        if (chunk) seen.add(chunk);
      }
    }
    return seen;
  }

  private chunkAt(x: number, z: number): Chunk | undefined {
    return this.chunks.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);
  }
}

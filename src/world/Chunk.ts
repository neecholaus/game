import { BufferAttribute, BufferGeometry, Mesh, Sphere, type Material } from 'three';
import { CONFIG } from '../config';
import { clamp, lerp } from '../core/math';
import { describeGround, type Site } from './biomes';
import { PROPS } from './props/catalog';
import { scatterArea, type PropInstance } from './scatter';
import { roadProps } from './wrecks';
import { tentProps } from './tents';
import type { WorldGen } from './WorldGen';

const SIZE = CONFIG.world.chunkSize;
const SEG = CONFIG.world.chunkSegments;
const STEP = SIZE / SEG;
const ROW = SEG + 1;
/** Props this far outside still shade our edge, so borders match. */
const MARGIN = 4;

let sharedIndex: BufferAttribute | null = null;
function terrainIndex(): BufferAttribute {
  if (sharedIndex) return sharedIndex;
  const idx = new Uint32Array(SEG * SEG * 6);
  let k = 0;
  for (let j = 0; j < SEG; j++) {
    for (let i = 0; i < SEG; i++) {
      const a = j * ROW + i, b = a + 1, c = a + ROW, d = c + 1;
      idx.set([a, c, b, b, c, d], k);
      k += 6;
    }
  }
  return (sharedIndex = new BufferAttribute(idx, 1));
}

let coarseIndex: BufferAttribute | null = null;
/** A quarter of the triangles, for land some way off. The outer edge keeps every point, so squares still meet without a crack. */
function farIndex(): BufferAttribute {
  if (coarseIndex) return coarseIndex;
  const out: number[] = [];
  for (let j = 0; j < SEG; j += 2) for (let i = 0; i < SEG; i += 2) {
    const a = j * ROW + i, b = a + 2, c = a + 2 * ROW, d = c + 2;
    const west = i === 0, east = i === SEG - 2, north = j === 0, south = j === SEG - 2;
    if (!west && !east && !north && !south) { out.push(a, c, b, b, c, d); continue; }
    // Round the edge of the cell, and in to its middle.
    const rim = [a, ...(west ? [a + ROW] : []), c, ...(south ? [c + 1] : []), d, ...(east ? [b + ROW] : []), b, ...(north ? [a + 1] : [])], middle = a + ROW + 1;
    rim.forEach((p, k) => out.push(middle, p, rim[(k + 1) % rim.length]));
  }
  return (coarseIndex = new BufferAttribute(new Uint32Array(out), 1));
}

type Sample = ReturnType<WorldGen['sample']>;

interface Shape { heights: Float32Array; position: Float32Array; normal: Float32Array; surface: Float32Array; road: Float32Array }
/** The ground itself, from samples a point further out than it all round. */
function* shape(cx: number, cz: number, samples: Sample[]): Generator<void, Shape> {
  const x0 = cx * SIZE, z0 = cz * SIZE, heights = new Float32Array(ROW * ROW);
  const pad = ROW + 2;

  const position = new Float32Array(ROW * ROW * 3);
  const normal = new Float32Array(ROW * ROW * 3);
  const surface = new Float32Array(ROW * ROW * 4), road = new Float32Array(ROW * ROW * 3);
  for (let j = 0; j < ROW; j++) {
    if (j % 8 === 0) yield;
    for (let i = 0; i < ROW; i++) {
      const v = j * ROW + i;
      const p = (j + 1) * pad + i + 1;
      const s = samples[p];
      const gx = (samples[p + 1].height - samples[p - 1].height) / (2 * STEP);
      const gz = (samples[p + pad].height - samples[p - pad].height) / (2 * STEP);
      const slope = Math.hypot(gx, gz);
      const inv = 1 / Math.sqrt(1 + slope * slope);
      const ground = describeGround({ ...s, slope });
      heights[v] = s.height;
      position.set([x0 + i * STEP, s.height, z0 + j * STEP], v * 3);
      normal.set([-gx * inv, inv, -gz * inv], v * 3);
      // Below nothing is grass, so one number says both.
      surface.set([s.iceBlend, ground.rock, ground.snowDepth - ground.bare, 0], v * 4);
      // Far from it the first number only has to be large.
      road.set([s.road || s.along ? s.across : 99, s.along, s.road], v * 3);
    }
  }
  return { heights, position, normal, surface, road };
}

/** Make a chunk a little at a time, so the work can be spread over several frames. */
export function* buildChunk(gen: WorldGen, cx: number, cz: number, material: Material): Generator<void, Chunk> {
  // One extra ring of samples so normals match across chunk borders.
  const pad = ROW + 2;
  const samples = new Array<Sample>(pad * pad);
  for (let j = 0; j < pad; j++) {
    for (let i = 0; i < pad; i++) samples[j * pad + i] = gen.sample(cx * SIZE + (i - 1) * STEP, cz * SIZE + (j - 1) * STEP);
    yield;
  }
  const chunk = new Chunk(cx, cz, material, yield* shape(cx, cz, samples));
  yield;
  yield* chunk.plant(gen);
  return chunk;
}

/** One tile of the world: its ground mesh, its props, and the height data gameplay walks on. */
export class Chunk {
  readonly mesh: Mesh;
  readonly props: PropInstance[] = [];
  readonly solids: PropInstance[] = [];
  /** Encloses the ground and everything standing on it. */
  readonly bounds: Sphere;
  /** Raised whenever the props change, so the renderer knows to look again. */
  version = 0;
  far = true;
  /** Chunks away from the player. */
  ring = 99;
  private heights: Float32Array;

  constructor(readonly cx: number, readonly cz: number, material: Material, { heights, position, normal, surface, road }: Shape) {
    this.heights = heights;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(normal, 3));
    g.setAttribute('surface', new BufferAttribute(surface, 4));
    g.setAttribute('road', new BufferAttribute(road, 3));
    g.setIndex(terrainIndex());
    g.computeBoundingSphere();
    this.mesh = new Mesh(g, material);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;

    this.bounds = g.boundingSphere!.clone();
    this.bounds.radius += 16; // tall trees, and those leaning out over the edge
  }

  /** Scatter everything that grows here. Call once, before the chunk is shown. */
  *plant(gen: WorldGen): Generator<void, void> {
    const x0 = this.cx * SIZE, z0 = this.cz * SIZE;
    const nearby = yield* scatterArea(gen, x0 - MARGIN, z0 - MARGIN, SIZE + MARGIN * 2, (x, z): Site => {
      const slope = Math.hypot(this.heightAt(x + 0.8, z) - this.heightAt(x - 0.8, z), this.heightAt(x, z + 0.8) - this.heightAt(x, z - 0.8)) / 1.6;
      return { ...gen.sample(x, z), height: this.heightAt(x, z), slope };
    });
    const grown = nearby.length;
    nearby.push(...roadProps(gen.roadside, x0, z0, SIZE, (x, z) => this.heightAt(x, z)));
    if (gen.crags) nearby.push(...gen.crags.props(x0, z0, SIZE, (x, z) => this.heightAt(x, z)));
    nearby.push(...tentProps(gen, x0, z0, SIZE, (x, z) => this.heightAt(x, z)));
    for (let i = grown; i < nearby.length; i++) { const { bare } = gen.sample(nearby[i].x, nearby[i].z); if (bare > 0) nearby[i].bare = bare; }
    for (const p of nearby) {
      if (p.x < x0 || p.z < z0 || p.x >= x0 + SIZE || p.z >= z0 + SIZE) continue;
      this.props.push(p);
      if (p.radius > 0) this.solids.push(p);
    }
    this.shadeGround(this.mesh.geometry.getAttribute('surface').array as Float32Array, nearby, x0, z0);
  }

  /** Draw it in full, or simply. What stands on it always goes by the full shape. */
  simplify(yes: boolean): void { this.mesh.geometry.setIndex(yes ? farIndex() : terrainIndex()); }

  add(p: PropInstance): void {
    this.props.push(p);
    if (p.radius > 0) this.solids.push(p);
    this.version++;
  }

  remove(matches: (p: PropInstance) => boolean): void {
    for (const list of [this.props, this.solids]) {
      for (let i = list.length - 1; i >= 0; i--) if (matches(list[i])) list.splice(i, 1);
    }
    this.version++;
  }

  /** Record how sheltered each vertex is by the trees above it. */
  private shadeGround(surface: Float32Array, props: PropInstance[], x0: number, z0: number): void {
    for (const p of props) {
      const radius = (PROPS[p.kind].canopy ?? 0) * p.scale;
      if (radius === 0) continue;
      const lo = (v: number) => clamp(Math.ceil((v - radius) / STEP), 0, ROW);
      const hi = (v: number) => clamp(Math.floor((v + radius) / STEP), -1, SEG);
      for (let j = lo(p.z - z0); j <= hi(p.z - z0); j++) {
        for (let i = lo(p.x - x0); i <= hi(p.x - x0); i++) {
          const d = Math.hypot(x0 + i * STEP - p.x, z0 + j * STEP - p.z) / radius;
          if (d >= 1) continue;
          const at = (j * ROW + i) * 4 + 3;
          surface[at] = 1 - (1 - surface[at]) * (1 - 0.85 * (1 - d * d));
        }
      }
    }
  }

  /** Height of the rendered triangle at a point, so feet meet exactly what is drawn. */
  heightAt(x: number, z: number): number {
    const fx = Math.min(SEG - 1e-4, Math.max(0, (x - this.cx * SIZE) / STEP));
    const fz = Math.min(SEG - 1e-4, Math.max(0, (z - this.cz * SIZE) / STEP));
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    const h = this.heights;
    const a = h[j * ROW + i], b = h[j * ROW + i + 1], c = h[(j + 1) * ROW + i], d = h[(j + 1) * ROW + i + 1];
    return u + v < 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + lerp(0, b - d, 1 - v);
  }

  dispose(): void {
    // The index buffer is shared, so detach it before freeing the rest.
    this.mesh.geometry.setIndex(null);
    this.mesh.geometry.dispose();
  }
}

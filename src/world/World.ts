import { Group, Mesh, PlaneGeometry, type Material, type Vector3 } from 'three';
import { CONFIG } from '../config';
import { Chunk } from './Chunk';
import { describeGround, type Ground, type Site } from './biomes';
import { PropRenderer } from './props/PropRenderer';
import { createSeaMaterial } from './seaMaterial';
import { createTerrainMaterial } from './terrainMaterial';
import { closestOn, type PropInstance } from './scatter';
import type { WorldGen } from './WorldGen';

const SIZE = CONFIG.world.chunkSize;

/** Streams chunks around the player and answers questions about the ground. */
export class World {
  readonly group = new Group();
  private chunks = new Map<string, Chunk>();
  private material: Material = createTerrainMaterial();
  private props: PropRenderer;
  private sea: Mesh;
  private centre = '';

  constructor(readonly gen: WorldGen) {
    this.props = new PropRenderer(gen.seed);
    this.sea = new Mesh(
      new PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2),
      createSeaMaterial(),
    );
    this.sea.position.y = -0.35;
    this.group.add(this.props.group, this.sea);
  }

  /** Call every frame. Builds at most `budget` chunks, nearest first. */
  update(x: number, z: number, budget = 1): void {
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
    missing.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of missing.slice(0, budget)) {
      const chunk = new Chunk(this.gen, i, j, this.material);
      this.chunks.set(`${i},${j}`, chunk);
      this.group.add(chunk.mesh);
      changed = true;
    }

    if (changed) {
      for (const c of this.chunks.values()) c.far = Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > detailRadius;
      this.props.rebuild(this.chunks.values());
    }
  }

  heightAt(x: number, z: number): number {
    return this.chunkAt(x, z)?.heightAt(x, z) ?? this.gen.sample(x, z).height;
  }

  /** Everything gameplay might want to know about a spot. */
  siteAt(x: number, z: number): Site & Ground {
    const e = 0.8;
    const slope = Math.hypot(this.heightAt(x + e, z) - this.heightAt(x - e, z), this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    const site = { ...this.gen.sample(x, z), height: this.heightAt(x, z), slope };
    return { ...site, ...describeGround(site) };
  }

  /** Push a circle out of any solid props it overlaps. */
  resolveCollisions(pos: Vector3, radius: number): void {
    for (const chunk of this.chunksNear(pos.x, pos.z, 3)) {
      for (const p of chunk.solids) {
        const c = closestOn(p, pos.x, pos.z);
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const min = p.radius + radius;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        pos.x = c.x + (dx / d) * min;
        pos.z = c.z + (dz / d) * min;
      }
    }
  }

  /** Every prop whose centre lies within `reach`. */
  propsNear(x: number, z: number, reach: number): PropInstance[] {
    const out: PropInstance[] = [];
    for (const chunk of this.chunksNear(x, z, reach)) {
      for (const p of chunk.props) if (Math.hypot(p.x - x, p.z - z) < reach) out.push(p);
    }
    return out;
  }

  dispose(): void {
    for (const c of this.chunks.values()) c.dispose();
    this.props.dispose();
    this.material.dispose();
    this.sea.geometry.dispose();
    (this.sea.material as Material).dispose();
  }

  private chunksNear(x: number, z: number, reach: number): Set<Chunk> {
    const seen = new Set<Chunk>();
    for (const [ox, oz] of [[-reach, -reach], [reach, -reach], [-reach, reach], [reach, reach]]) {
      const chunk = this.chunkAt(x + ox, z + oz);
      if (chunk) seen.add(chunk);
    }
    return seen;
  }

  private chunkAt(x: number, z: number): Chunk | undefined {
    return this.chunks.get(`${Math.floor(x / SIZE)},${Math.floor(z / SIZE)}`);
  }
}

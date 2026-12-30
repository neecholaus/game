import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../core/math';

/** A rounded cone from a to b. With a === b it is a sphere; `flat` squashes it front to back. */
export interface Shape {
  bone: number;
  a: Vector3; b: Vector3;
  ra: number; rb: number;
  color: Color;
  /** Softness of the join with what came before. */
  blend: number;
  flat: number;
  /** Cut off level below this height, for a coat hem or cuff. */
  hem: number;
  /** What it is made of, where that changes how it is painted: waxed canvas, or ribbed knitting. */
  finish?: 'waxed' | 'coat' | 'knit' | 'dyed';
  /** Part of one leg only, 1 for the left: below the crotch it never joins or follows the other. */
  leg?: 1 | -1;
  /** Taken away from what came before, instead of added. */
  carve?: boolean;
}

/** Where the legs part, in metres above the ground, and where they are one again. */
const PARTED = 0.76, JOINED = 0.88;

function distance(s: Shape, x: number, y: number, z: number): number {
  // Squash about the shape's own middle so flattened parts stay in place.
  const midZ = (s.a.z + s.b.z) / 2;
  const pz = midZ + (z - midZ) / s.flat;
  const bx = s.b.x - s.a.x, by = s.b.y - s.a.y, bz = s.b.z - s.a.z;
  const len2 = bx * bx + by * by + bz * bz;
  const t = len2 > 0 ? clamp(((x - s.a.x) * bx + (y - s.a.y) * by + (pz - s.a.z) * bz) / len2) : 0;
  const d = Math.hypot(x - s.a.x - bx * t, y - s.a.y - by * t, pz - s.a.z - bz * t) - lerp(s.ra, s.rb, t);
  return Math.max(s.flat < 1 ? d * lerp(s.flat, 1, 0.5) : d, s.hem - y);
}

function softMin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Melt a list of shapes into one smooth skinned mesh (surface nets over a distance field).
 * Changing the character is a matter of editing shapes, with no modelling package involved.
 */
export function sculpt(shapes: Shape[], boneCount: number, cell = 0.017): BufferGeometry {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = min.clone().negate();
  for (const s of shapes) {
    const r = Math.max(s.ra, s.rb) + 0.06;
    for (const p of [s.a, s.b]) {
      min.min(new Vector3(p.x - r, p.y - r, p.z - r));
      max.max(new Vector3(p.x + r, p.y + r, p.z + r));
    }
  }
  // A column of points runs exactly down the middle, so there is always a gap between the legs however coarse the cells.
  const split = shapes.some((s) => s.leg);
  if (split) min.x = Math.floor(min.x / cell) * cell;
  const nx = Math.ceil((max.x - min.x) / cell) + 1;
  const ny = Math.ceil((max.y - min.y) / cell) + 1;
  const nz = Math.ceil((max.z - min.z) / cell) + 1;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  // Each shape only touches the cells around it.
  const field = new Float32Array(nx * ny * nz).fill(1);
  for (const s of shapes) {
    const r = Math.max(s.ra, s.rb) + 0.08 + s.blend;
    const lo = (axis: 'x' | 'y' | 'z') => Math.max(0, Math.floor((Math.min(s.a[axis], s.b[axis]) - r - min[axis]) / cell));
    const hi = (axis: 'x' | 'y' | 'z', n: number) => Math.min(n - 1, Math.ceil((Math.max(s.a[axis], s.b[axis]) + r - min[axis]) / cell));
    for (let k = lo('z'); k <= hi('z', nz); k++)
      for (let j = lo('y'); j <= hi('y', ny); j++)
        for (let i = lo('x'); i <= hi('x', nx); i++) {
          const n = at(i, j, k);
          if (s.leg && (min.x + i * cell) * s.leg < cell * 0.25 && min.y + j * cell < PARTED) continue;
          const d = distance(s, min.x + i * cell, min.y + j * cell, min.z + k * cell);
          field[n] = s.carve ? -softMin(-field[n], d, s.blend) : softMin(field[n], d, s.blend);
        }
  }

  const carved = shapes.some((s) => s.carve);
  /** How far off the surface somewhere is, with what has been carved away counted as open. */
  const gapAt = (x: number, y: number, z: number): number => {
    let gap = Infinity;
    for (const s of shapes) { const d = distance(s, x, y, z); gap = s.carve ? Math.max(gap, -d) : Math.min(gap, d); }
    return gap;
  };

  const positions: number[] = [];
  const index: number[] = [];
  const vertexOf = new Int32Array(field.length).fill(-1);
  const corners = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const n = at(i, j, k);
        let count = 0, x = 0, y = 0, z = 0;
        for (const [a, b] of edges) {
          const da = field[n + corners[a]], db = field[n + corners[b]];
          if (da < 0 === db < 0) continue;
          const t = da / (da - db);
          x += lerp(a & 1, b & 1, t);
          y += lerp((a >> 1) & 1, (b >> 1) & 1, t);
          z += lerp(a >> 2, b >> 2, t);
          count++;
        }
        if (!count) continue;
        vertexOf[n] = positions.length / 3;
        positions.push(min.x + (i + x / count) * cell, min.y + (j + y / count) * cell, min.z + (k + z / count) * cell);
      }

  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const n = at(i, j, k);
        const inside = field[n] < 0;
        const v = vertexOf;
        if (inside !== field[n + 1] < 0) quad(v[at(i, j - 1, k - 1)], v[at(i, j, k - 1)], v[n], v[at(i, j - 1, k)], !inside);
        if (inside !== field[n + nx] < 0) quad(v[at(i - 1, j, k - 1)], v[at(i - 1, j, k)], v[n], v[at(i, j, k - 1)], !inside);
        if (inside !== field[n + nx * ny] < 0) quad(v[at(i - 1, j - 1, k)], v[at(i, j - 1, k)], v[n], v[at(i - 1, j, k)], !inside);
      }

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const normals = g.getAttribute('normal');

  const count = positions.length / 3;
  const colors = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const boneDist = new Float32Array(boneCount);
  const tint = new Color(), grain = new Float32Array(count * 3), way = new Vector3(), finish = new Float32Array(count * 2);
  let made: Shape['finish'];
  for (let v = 0; v < count; v++) {
    const [x, y, z] = [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
    boneDist.fill(Infinity);
    // How much the far leg has to say here.
    const far = split ? smoothstep(PARTED, JOINED, y) : 1;
    let nearest = Infinity;
    for (const s of shapes) {
      const d = distance(s, x, y, z);
      if (s.carve) { if (d < 0.0025) tint.copy(s.color); continue; }
      const across = s.leg !== undefined && x * s.leg < 0;
      if (!across || far > 0) boneDist[s.bone] = Math.min(boneDist[s.bone], across ? d + (1 - far) * 0.07 : d);
      // Later shapes win ties, so layers such as cuffs sit on top.
      if (d < nearest + 0.002) { nearest = Math.min(nearest, d); tint.copy(s.color); made = s.finish; if (s.a.distanceToSquared(s.b) > 4e-4) way.subVectors(s.b, s.a).normalize(); else way.set(0, 1, 0); }
    }
    // The brush runs along whatever the shape is, up being the same as down.
    if (way.y < 0) way.negate();
    grain.set([way.x, way.y, way.z], v * 3);
    finish.set([made === 'waxed' ? 1 : made === 'coat' ? 2 : made === 'dyed' ? -1 : 0, made === 'knit' ? 1 : 0], v * 2);
    // Darken creases: a little way out from the surface, is something else close by?
    const reach = carved ? 0.02 : 0.05;
    const [ox, oy, oz] = [x + normals.getX(v) * reach, y + normals.getY(v) * reach, z + normals.getZ(v) * reach];
    const open = clamp(gapAt(ox, oy, oz) / reach);
    const shade = lerp(0.45, 1, open) * lerp(0.86, 1.04, smoothstep(0, 1.6, y));
    colors.set([tint.r * shade, tint.g * shade, tint.b * shade], v * 3);

    const weights = Array.from(boneDist, (d, bone) => ({ bone, w: Math.max(0, 1 - (d - nearest) / 0.07) ** 2 }))
      .sort((a, b) => b.w - a.w).slice(0, 4);
    const total = weights.reduce((sum, w) => sum + w.w, 0);
    weights.forEach((w, i) => { skinIndex[v * 4 + i] = w.bone; skinWeight[v * 4 + i] = w.w / total; });
  }

  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.setAttribute('finish', new BufferAttribute(finish, 2));
  g.setAttribute('grain', new BufferAttribute(grain, 3));
  g.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
  return g;
}

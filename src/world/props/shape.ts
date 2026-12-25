import type { BufferGeometry } from 'three';

const CELLS = 28;
interface Shape { x0: number; z0: number; dx: number; dz: number; tops: Float32Array }
const known = new WeakMap<BufferGeometry, Shape>();

/** The height of a model's upper surface over a grid, worked out once for each model. */
function shapeOf(geometry: BufferGeometry): Shape {
  const kept = known.get(geometry);
  if (kept) return kept;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!, p = geometry.getAttribute('position'), index = geometry.index;
  const shape: Shape = { x0: min.x, z0: min.z, dx: (max.x - min.x) / CELLS, dz: (max.z - min.z) / CELLS, tops: new Float32Array((CELLS + 1) ** 2).fill(-Infinity) };
  for (let t = 0, n = index ? index.count : p.count; t < n; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k));
    const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), cx = p.getX(c), cz = p.getZ(c), area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) continue;
    const i0 = Math.ceil((Math.min(ax, bx, cx) - min.x) / shape.dx), i1 = Math.floor((Math.max(ax, bx, cx) - min.x) / shape.dx), j0 = Math.ceil((Math.min(az, bz, cz) - min.z) / shape.dz), j1 = Math.floor((Math.max(az, bz, cz) - min.z) / shape.dz);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = min.x + i * shape.dx, z = min.z + j * shape.dz, u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const at = j * (CELLS + 1) + i;
      shape.tops[at] = Math.max(shape.tops[at], p.getY(a) + (p.getY(b) - p.getY(a)) * u + (p.getY(c) - p.getY(a)) * v);
    }
  }
  known.set(geometry, shape);
  return shape;
}

/** Height of a model's surface above its own origin at (x, z) in its own space, or -Infinity beside it. */
export function topAt(geometry: BufferGeometry, x: number, z: number): number {
  const s = shapeOf(geometry), i = (x - s.x0) / s.dx, j = (z - s.z0) / s.dz, i0 = Math.floor(i), j0 = Math.floor(j);
  if (i0 < 0 || j0 < 0 || i0 >= CELLS || j0 >= CELLS) return -Infinity;
  const at = (a: number, b: number) => s.tops[b * (CELLS + 1) + a], u = i - i0, v = j - j0;
  const corners = [at(i0, j0), at(i0 + 1, j0), at(i0, j0 + 1), at(i0 + 1, j0 + 1)];
  if (corners.some((c) => c === -Infinity)) return Math.max(...corners);
  return (corners[0] * (1 - u) + corners[1] * u) * (1 - v) + (corners[2] * (1 - u) + corners[3] * u) * v;
}

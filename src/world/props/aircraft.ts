import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { box } from './goods';
import { MeshBuilder } from './MeshBuilder';

const SKIN = new Color(0x9aa0a0), STRIPE = new Color(0x8c2f22), INSIDE = new Color(0x1a1c1d), SNOW = new Color(0xcfdae8), GLASS = new Color(0x10161b), RIB = new Color(0x5b605c);
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A length of hull through stations of (x, radius, height of its middle). The torn end is ragged, and one can see in. */
function hull(m: MeshBuilder, rng: Rng, far: boolean, stations: [number, number, number][], torn: 'front' | 'back'): void {
  const sides = far ? 10 : 20, last = stations.length - 1, open = torn === 'front' ? last : 0, jag = Array.from({ length: sides }, () => rng() * 0.95);
  const at = (i: number, k: number, inset = 0): Vector3 => {
    const [x, r, y] = stations[i], a = (k / sides) * Math.PI * 2, j = i === open ? (jag[k % sides] - 0.35) * (torn === 'front' ? 1 : -1) : 0;
    return v(x + j, y + Math.sin(a) * (r - inset), Math.cos(a) * (r - inset));
  };
  for (let i = 0; i < last; i++) for (let k = 0; k < sides; k++) {
    const up = Math.sin(((k + 0.5) / sides) * Math.PI * 2), band = up > -0.12 && up < 0.12, x = (stations[i][0] + stations[i + 1][0]) / 2;
    const color = (up > 0.72 ? SNOW : band ? STRIPE : SKIN).clone().multiplyScalar(up > 0.72 ? 1 : 0.82 + ((i * 7 + k * 3) % 5) * 0.045);
    const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1);
    m.tri([a, b, c], [color, color, color]); m.tri([a, c, d], [color, color, color]);
    const e = at(i, k, 0.05), f = at(i + 1, k, 0.05), g = at(i + 1, k + 1, 0.05), h = at(i, k + 1, 0.05);
    m.tri([e, g, f], [INSIDE, INSIDE, INSIDE]); m.tri([e, h, g], [INSIDE, INSIDE, INSIDE]);
    if (far || up < 0.25 || up > 0.52 || stations[i][1] < 0.95 || Math.abs(stations[i][1] - stations[i + 1][1]) > 0.2) continue;
    // A round window in most panels.
    const [, r, y] = stations[i], tilt = Math.asin(0.36), z = Math.cos(((k + 0.5) / sides) * Math.PI * 2) > 0 ? 1 : -1;
    m.tube(v(x, y + 0.36 * r, z * Math.cos(tilt) * (r - 0.03)), v(x, y + 0.375 * r, z * Math.cos(tilt) * (r + 0.012)), 0.17, 0.17, 10, RIB);
    m.tube(v(x, y + 0.375 * r, z * Math.cos(tilt) * (r + 0.012)), v(x, y + 0.376 * r, z * Math.cos(tilt) * (r + 0.02)), 0.14, 0.001, 10, GLASS);
  }
  if (far) return;
  // Ribs and hanging wires at the tear, and a floor with two rows of seats going back into the dark.
  const [x, r, y] = stations[open], way = torn === 'front' ? -1 : 1;
  for (let n = 0; n < 3; n++) for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283, b = ((k + 1) / 14) * 6.283, q = x + way * (0.35 + n * 0.75); m.tube(v(q, y + Math.sin(a) * (r - 0.07), Math.cos(a) * (r - 0.07)), v(q, y + Math.sin(b) * (r - 0.07), Math.cos(b) * (r - 0.07)), 0.025, 0.025, 4, RIB); }
  for (let n = 0; n < 6; n++) { const z = (rng() - 0.5) * r * 1.3, top = y + Math.sqrt(Math.max(0, r * r - z * z)) - 0.08, q = x + way * rng() * 0.5; m.tube(v(q, top, z), v(q - way * rng() * 0.4, top - 0.4 - rng() * 0.6, z + (rng() - 0.5) * 0.3), 0.012, 0.01, 4, new Color(n % 2 ? 0x7a2a20 : 0x15161a)); }
  box(m, [x + way * 2.3, y - r * 0.62, 0], [4.2, 0.06, r * 1.5], 0x2b2a27);
  for (let n = 0; n < 3; n++) for (const s of [1, -1]) { box(m, [x + way * (0.9 + n * 1.05), y - r * 0.32, s * r * 0.5], [0.46, 0.14, 0.5], 0x4a3a30); box(m, [x + way * (0.9 + n * 1.05) - 0.2, y - r * 0.32 + 0.38, s * r * 0.5], [0.12, 0.72, 0.5], 0x54443a); }
}
/** The front half, nose at +X, torn behind. */
export function buildPlaneNose(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  hull(m, rng, far, [[-5, 1.3, 1.25], [-3.8, 1.3, 1.25], [-2.6, 1.3, 1.25], [-1.4, 1.3, 1.25], [-0.2, 1.3, 1.25], [1, 1.28, 1.24], [2.2, 1.2, 1.18], [3.2, 1, 1.05], [4, 0.68, 0.92], [4.5, 0.3, 0.84], [4.62, 0.01, 0.82]], 'back');
  // The windscreen, and the stump of a wing on each side.
  for (const s of [1, -1]) { box(m, [2.55, 2.12, s * 0.36], [0.5, 0.36, 0.5], 0x10161b); box(m, [-1.2, 0.72, s * 1.55], [2.6, 0.24, 0.9], 0x868c8c); box(m, [-1.2, 0.86, s * 1.55], [2.4, 0.06, 0.85], 0xcfdae8); }
  // Snow pushed up before it.
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; m.tube(v(4.4 + Math.cos(a) * 0.7, -0.4, Math.sin(a) * 2), v(4.5 + Math.cos(a) * 0.5, 0.75 - Math.abs(a) * 0.25, Math.sin(a) * 1.8), 1, 0.3, far ? 5 : 8, SNOW); }
  return m.build();
}
/** The back half: torn at +X, with the fin standing high enough to be seen over the trees round about. */
export function buildPlaneTail(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  hull(m, rng, far, [[-6.2, 0.18, 2.05], [-5, 0.45, 1.85], [-3.8, 0.75, 1.6], [-2.6, 1, 1.4], [-1.4, 1.2, 1.3], [-0.2, 1.3, 1.25], [1, 1.3, 1.25], [2.2, 1.3, 1.25], [3.4, 1.3, 1.25]], 'front');
  const slab = (p: Vector3[], thick: number, color: Color) => {
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize().multiplyScalar(thick), a = p.map((q) => q.clone().add(n)), b = p.map((q) => q.clone().sub(n)), k: [Color, Color, Color] = [color, color, color];
    m.tri([a[0], a[1], a[2]], k); m.tri([a[0], a[2], a[3]], k); m.tri([b[0], b[2], b[1]], k); m.tri([b[0], b[3], b[2]], k);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.tri([a[i], b[i], b[j]], k); m.tri([a[i], b[j], a[j]], k); }
  };
  slab([v(-3.1, 2.1, 0), v(-6.1, 2.1, 0), v(-6.7, 5.4, 0), v(-5.2, 5.4, 0)], 0.09, STRIPE);
  for (const s of [1, -1]) slab([v(-4.4, 1.95, s * 0.3), v(-6, 1.95, s * 0.2), v(-6.1, s > 0 ? 2.1 : 1.3, s * 3.1), v(-5.3, s > 0 ? 2.1 : 1.3, s * 3.1)], 0.07, SKIN);
  box(m, [-5.95, 5.46, 0], [1.4, 0.09, 0.2], 0xcfdae8);
  return m.build();
}
/** A wing by itself, flat in the snow and bent at the end. */
export function buildPlaneWing(_: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  for (let i = 0; i < 6; i++) { const w = 2.5 - i * 0.24, y = 0.2 + (i > 3 ? (i - 3) * 0.28 : 0); box(m, [-3.4 + i * 1.35, y, 0], [1.37, 0.24 - i * 0.02, w], i % 2 ? 0x8f9595 : 0x979d9d); box(m, [-3.4 + i * 1.35, y + 0.15, 0.1], [1.3, 0.07, w * 0.82], 0xcfdae8); }
  if (!far) for (let i = 0; i < 5; i++) m.tube(v(-4, 0.15 + (i % 2) * 0.12, -0.9 + i * 0.45), v(-4.35 - (i % 3) * 0.2, 0.2, -0.95 + i * 0.47), 0.03, 0.02, 4, RIB);
  return m.build();
}
/** An engine that came off, its propeller folded back. Nose at +X. */
export function buildPlaneEngine(_: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder(), n = far ? 8 : 16, dark = new Color(0x26282a);
  m.tube(v(-0.9, 0.55, 0), v(0.6, 0.6, 0), 0.5, 0.66, n, SKIN, SNOW); m.tube(v(0.6, 0.6, 0), v(0.62, 0.6, 0), 0.66, 0.2, n, dark); m.tube(v(0.55, 0.6, 0), v(1, 0.62, 0), 0.2, 0.05, 8, STRIPE); m.tube(v(-0.9, 0.55, 0), v(-0.92, 0.55, 0), 0.5, 0.01, n, dark);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, y = Math.cos(a), z = Math.sin(a); m.tube(v(0.85, 0.62 + y * 0.15, z * 0.15), v(0.7, 0.62 + y * 0.8, z * 0.8), 0.08, 0.09, 5, dark); m.tube(v(0.7, 0.62 + y * 0.8, z * 0.8), v(0.1, 0.62 + y * 1.15, z * 1.15), 0.09, 0.04, 5, dark); }
  return m.build();
}
/** Two or three cases, one burst open. */
export function buildLuggage(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), hues = [0x6b3f2a, 0x31485c, 0x74312c, 0x4d5340, 0x8a7348, 0x2b2c30];
  const pick = () => hues[Math.floor(rng() * hues.length)];
  box(m, [0, 0.12, 0], [0.72, 0.24, 0.48], pick()); box(m, [0, 0.27, 0], [0.7, 0.06, 0.46], 0xcfdae8);
  box(m, [0.9, 0.09, 0.5], [0.62, 0.16, 0.44], pick()); box(m, [0.9, 0.3, 0.76], [0.62, 0.42, 0.07], pick());
  for (let i = 0; i < 5; i++) box(m, [0.55 + rng() * 1.2, 0.03, -0.5 + rng() * 1.3], [0.3 + rng() * 0.25, 0.05, 0.22 + rng() * 0.2], [0xa89a82, 0x7a4a44, 0x4c5d70, 0xc4bfae][i % 4]);
  return m.build();
}

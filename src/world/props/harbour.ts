import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { box } from './goods';
import { MeshBuilder } from './MeshBuilder';

const PLANK = 0x5a4c3e, GREY = new Color(0x4d453c), SNOW = 0xcfdae8, ROPE = new Color(0x8a7a5c), IRON = new Color(0x2c2f31);
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Planks on piles, a few gone. Its length is X. */
export function buildJetty(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder(), n = far ? 8 : 34;
  for (let i = 0; i < n; i++) {
    if (!far && rng() < 0.1) continue;
    const x = -7.8 + ((i + 0.5) * 15.6) / n;
    box(m, [x, 0.74 + rng() * 0.02, (rng() - 0.5) * 0.1], [(15.6 / n) * 0.88, 0.07, 1.9], i % 3 ? PLANK : 0x4c4036);
    if (rng() < 0.75) box(m, [x, 0.81, (rng() - 0.5) * 0.3], [(15.6 / n) * 0.86, 0.06, 1.2 + rng() * 0.5], SNOW);
  }
  for (const s of [1, -1]) { box(m, [0, 0.62, s * 0.75], [15.6, 0.16, 0.14], 0x42382f); for (let i = 0; i < 6; i++) m.tube(v(-7.4 + i * 2.96, -0.6, s * 0.95), v(-7.4 + i * 2.96, i % 2 ? 1.5 : 1.15, s * 0.98), 0.12, 0.1, far ? 5 : 8, GREY, new Color(SNOW)); }
  return m.build();
}

/** A small trawler, heeled over where the ice closed on it. Bow at +X. Her mast can be seen from well inland. */
export function buildTrawler(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder(), hull = new Color(0x2c4a5a), low = new Color(0x6a2a20), deck = new Color(0x6b5a48), rust = new Color(0x6d4a35);
  // Each station: x, half width, keel and gunwale.
  const st: [number, number, number, number][] = [[-5, 1.25, 0.25, 1.75], [-4, 1.6, 0, 1.7], [-1.5, 1.8, -0.2, 1.65], [1.2, 1.75, -0.2, 1.75], [3.2, 1.3, 0, 2], [4.6, 0.6, 0.45, 2.35], [5.5, 0.03, 1, 2.65]];
  const q = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, k: Color) => { m.tri([a, b, c], [k, k, k]); m.tri([a, c, d], [k, k, k]); m.tri([a, c, b], [k, k, k]); m.tri([a, d, c], [k, k, k]); };
  for (let i = 0; i < st.length - 1; i++) for (const s of [1, -1]) {
    const [x0, w0, k0, g0] = st[i], [x1, w1, k1, g1] = st[i + 1], paint = (rng() < 0.3 ? hull.clone().lerp(rust, 0.45) : hull), y0 = k0 + (g0 - k0) * 0.42, y1 = k1 + (g1 - k1) * 0.42;
    q(v(x0, k0, 0), v(x1, k1, 0), v(x1, y1, s * w1 * 0.86), v(x0, y0, s * w0 * 0.86), low); q(v(x0, y0, s * w0 * 0.86), v(x1, y1, s * w1 * 0.86), v(x1, g1, s * w1), v(x0, g0, s * w0), paint);
    q(v(x0, g0 - 0.45, 0), v(x1, g1 - 0.45, 0), v(x1, g1 - 0.45, s * w1), v(x0, g0 - 0.45, s * w0), i % 2 ? new Color(SNOW) : deck); m.tube(v(x0, g0, s * w0), v(x1, g1, s * w1), 0.06, 0.06, 5, new Color(0xb9b1a0));
  }
  q(v(-5, 0.25, 0), v(-5, 0.9, 1.07), v(-5, 1.75, 1.25), v(-5, 1.75, 0), hull); q(v(-5, 0.25, 0), v(-5, 0.9, -1.07), v(-5, 1.75, -1.25), v(-5, 1.75, 0), hull);
  // Wheelhouse aft, with its windows gone dark; a mast and boom forward of it.
  box(m, [-2.9, 2.25, 0], [2, 2.1, 2], 0xb7b3a6); box(m, [-2.9, 3.36, 0], [2.4, 0.12, 2.4], 0x6a2a20); box(m, [-2.9, 3.47, 0], [2.3, 0.12, 2.3], SNOW);
  box(m, [-1.89, 2.75, 0], [0.04, 0.6, 1.6], 0x10161b); for (const s of [1, -1]) box(m, [-2.7, 2.75, s * 1.01], [1.2, 0.55, 0.04], 0x10161b);
  m.tube(v(0.4, 1.2, 0), v(0.4, 7.6, 0), 0.1, 0.05, 7, GREY); m.tube(v(0.4, 2.9, 0), v(3.4, 5, 0.9), 0.07, 0.04, 6, GREY); m.tube(v(-3.6, 3.4, 0.6), v(-3.6, 4.3, 0.6), 0.13, 0.13, 7, IRON);
  if (!far) {
    for (const [a, b] of [[v(0.4, 7.5, 0), v(5.4, 2.7, 0)], [v(0.4, 7.5, 0), v(-4.9, 1.8, 0.9)], [v(0.4, 7.5, 0), v(-4.9, 1.8, -0.9)], [v(0.4, 7.2, 0), v(3.4, 5, 0.9)], [v(3.4, 5, 0.9), v(3.3, 3.1, 1)]]) m.tube(a, b, 0.018, 0.018, 4, ROPE);
    // A net hung from the boom, frozen stiff.
    for (let i = 0; i < 7; i++) m.tube(v(3.4, 3.7, 0.9), v(2.7 + i * 0.22, 2.1, 0.5 + (i % 3) * 0.35), 0.03, 0.05, 4, ROPE);
    box(m, [2.2, 1.55, -0.5], [0.8, 0.5, 0.6], 0x7a5a30); box(m, [2.2, 1.84, -0.5], [0.78, 0.08, 0.58], SNOW);
  }
  // Ice heaved up along her side.
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, x = -5 + i * 0.85, w = 1.4 - Math.max(0, x - 2) * 0.25; m.tube(v(x, -0.1, s * (w + 0.9)), v(x + 0.3, 0.45 + rng() * 0.5, s * (w + 0.35)), 0.55, 0.12, 4, new Color(0xa9c6d2)); }
  return m.build().rotateX(0.17);
}
/** A rowing boat turned over for the winter. */
export function buildDinghy(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), paint = new Color([0x31566b, 0x7a3226, 0x55614a][Math.floor(rng() * 3)]), st = [[-1.9, 0.5, 0.42], [-1, 0.72, 0.62], [0.2, 0.76, 0.66], [1.2, 0.55, 0.56], [1.95, 0.05, 0.3]];
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const [a, w, h] = st[i], [b, w1, h1] = st[i + 1], p = [v(a, 0, s * w), v(b, 0, s * w1), v(b, h1 * 0.75, s * w1 * 0.7), v(a, h * 0.75, s * w * 0.7), v(b, h1, 0), v(a, h, 0)], snow = new Color(SNOW), t = (x: Vector3, y: Vector3, z: Vector3, k: Color) => { if (s > 0) m.tri([x, y, z], [k, k, k]); else m.tri([x, z, y], [k, k, k]); }; t(p[0], p[1], p[2], paint); t(p[0], p[2], p[3], paint); t(p[3], p[2], p[4], snow); t(p[3], p[4], p[5], snow); }
  box(m, [-1.9, 0.2, 0], [0.05, 0.4, 0.9], 0x4c4036);
  return m.build();
}
/** Fish left hanging. Nobody has come back for them. */
export function buildFishRack(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  for (const x of [-1.8, 1.8]) for (const s of [1, -1]) m.tube(v(x, -0.2, s * 0.75), v(x, 2.25, s * -0.12), 0.05, 0.04, 5, GREY);
  for (const [y, z] of [[2, 0], [1.45, 0.24], [1.45, -0.24]]) {
    m.tube(v(-2.05, y, z), v(2.05, y, z), 0.035, 0.035, 5, GREY, new Color(SNOW));
    if (!far) for (let i = 0; i < 13; i++) { if (rng() < 0.25) continue; const x = -1.75 + i * 0.29, k = new Color(rng() < 0.5 ? 0x7f7a68 : 0x5f625c), l = 0.32 + rng() * 0.14; m.tube(v(x, y - 0.04, z), v(x, y - 0.04 - l * 0.6, z), 0.018, 0.055, 5, k); m.tube(v(x, y - 0.04 - l * 0.6, z), v(x, y - 0.04 - l, z), 0.055, 0.012, 5, k); }
  }
  return m.build();
}
/** Pots, a barrel and a coil of line. */
export function buildCreels(rng: Rng): BufferGeometry {
  const m = new MeshBuilder();
  for (const [x, y, z, r] of [[-0.35, 0.22, 0, 0.1], [0.4, 0.22, 0.1, -0.2], [0, 0.66, 0.05, 0.3]]) { box(m, [x, y - 0.2, z], [0.66, 0.05, 0.46], PLANK); for (let i = 0; i < 4; i++) { const a = x - 0.3 + i * 0.2; m.tube(v(a, y - 0.18, z - 0.21), v(a + r * 0.1, y + 0.2, z - 0.08), 0.015, 0.015, 4, ROPE); m.tube(v(a + r * 0.1, y + 0.2, z - 0.08), v(a, y - 0.18, z + 0.21), 0.015, 0.015, 4, ROPE); } box(m, [x, y + 0.21, z - 0.08], [0.62, 0.03, 0.06], PLANK); }
  m.tube(v(-0.85, 0, 0.35), v(-0.85, 0.85, 0.35), 0.29, 0.29, 10, new Color(rng() < 0.5 ? 0x33566a : 0x5a4030)); m.tube(v(-0.85, 0.85, 0.35), v(-0.85, 0.9, 0.35), 0.29, 0.02, 10, new Color(SNOW));
  return m.build();
}
/** A hole cut in the ice, an upturned crate, and a rod still set. */
export function buildIcehole(): BufferGeometry {
  const m = new MeshBuilder(), water = new Color(0x050c12);
  m.tube(v(0, 0.02, 0), v(0, 0.075, 0), 0.42, 0.34, 14, new Color(0xbcd2dc)); m.tube(v(0, 0.07, 0), v(0, 0.071, 0), 0.33, 0.001, 14, water);
  box(m, [0, 0.2, 1.15], [0.5, 0.36, 0.36], 0x7a5a30); m.tube(v(0, 0.1, 0.7), v(0.05, 0.75, -0.1), 0.02, 0.008, 4, GREY); m.tube(v(0.05, 0.75, -0.1), v(0.04, 0.07, -0.05), 0.004, 0.004, 3, new Color(0xc0c0b8));
  return m.build();
}
/** The bell that called the boats home in fog: two posts, a little roof, and a rope to pull. */
export function buildBell(_: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder(), brass = new Color(0x8a6a2c), n = far ? 7 : 14;
  for (const s of [1, -1]) m.tube(v(s * 0.55, -0.3, 0), v(s * 0.5, 2.9, 0), 0.09, 0.08, 6, GREY);
  box(m, [0, 2.75, 0], [1.3, 0.12, 0.14], 0x42382f);
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { box(m, [0, 3.2 - i * 0.1, s * (0.08 + i * 0.16)], [1.6, 0.05, 0.2], 0x4c4036); box(m, [0, 3.25 - i * 0.1, s * (0.08 + i * 0.16)], [1.55, 0.06, 0.19], SNOW); }
  m.tube(v(0, 2.7, 0), v(0, 2.52, 0), 0.05, 0.15, n, brass); m.tube(v(0, 2.52, 0), v(0, 2.24, 0), 0.15, 0.19, n, brass); m.tube(v(0, 2.24, 0), v(0, 2.14, 0), 0.19, 0.27, n, brass); m.tube(v(0, 2.3, 0), v(0, 2.08, 0), 0.03, 0.05, 6, IRON);
  m.tube(v(0, 2.1, 0), v(0.03, 1.15, 0.04), 0.014, 0.014, 4, ROPE); m.tube(v(0.03, 1.15, 0.04), v(0.03, 1, 0.04), 0.035, 0.03, 5, ROPE);
  return m.build();
}

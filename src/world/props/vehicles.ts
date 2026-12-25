import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { box } from './goods';
import { MeshBuilder } from './MeshBuilder';

type Shape = { stations: [x: number, top: number, cabin?: boolean][]; belt: number; foot: number; wide: number; roof: number; wheels: number[]; wheel: number };
const PAINTS = [0x7d2b26, 0x35516b, 0x8b8d8a, 0x4c5a45, 0xa08a52, 0x2f3236, 0xb9b6ab], GLASS = new Color(0x12171b), RUBBER = new Color(0x15161a), SNOW = new Color(0xc9d6e6);

/** Nose at +X. Each station is a slice across the car: how high its top is there, and whether that is roof. */
const SHAPES: Record<'sedan' | 'pickup' | 'van' | 'bus', Shape> = {
  sedan: { stations: [[-2.24, 0.74], [-2.14, 0.97], [-1.5, 1.03], [-0.86, 1.4, true], [0.32, 1.43, true], [1.02, 1.0], [2.0, 0.86], [2.22, 0.6]], belt: 0.93, foot: 0.27, wide: 0.89, roof: 0.6, wheels: [-1.36, 1.38], wheel: 0.33 },
  pickup: { stations: [[-2.6, 1.0], [-2.55, 1.03], [-0.62, 1.04], [-0.5, 1.72, true], [0.6, 1.74, true], [1.16, 1.18], [2.4, 1.05], [2.58, 0.7]], belt: 1.08, foot: 0.4, wide: 0.95, roof: 0.68, wheels: [-1.62, 1.66], wheel: 0.4 },
  van: { stations: [[-2.42, 1.5], [-2.36, 1.93, true], [0.9, 1.98, true], [1.35, 1.72, true], [1.86, 1.12], [2.32, 0.95], [2.44, 0.6]], belt: 1.12, foot: 0.32, wide: 0.96, roof: 0.78, wheels: [-1.5, 1.5], wheel: 0.35 },
  bus: { stations: [[-5.6, 2.7], [-5.5, 2.98, true], [4.3, 2.98, true], [4.62, 2.72, true], [4.72, 1.5], [5.7, 1.32], [5.86, 0.9]], belt: 1.62, foot: 0.45, wide: 1.23, roof: 1.05, wheels: [-3.5, 4.5], wheel: 0.5 },
};

export function buildVehicle(rng: Rng, far: boolean, kind: keyof typeof SHAPES, burnt = false): BufferGeometry {
  const m = new MeshBuilder(), { stations, belt, foot, wide, roof, wheels, wheel } = SHAPES[kind];
  const paint = burnt ? new Color(0x2a1d17) : kind === 'bus' ? new Color(0xb07d1f) : new Color(PAINTS[Math.floor(rng() * PAINTS.length)]), glass = burnt ? new Color(0x060505) : GLASS, dark = new Color(0x1a1b1d), last = stations.length - 1;
  // Half a slice, from the sill up over the roof.
  const slice = (i: number): Vector3[] => {
    const [x, top, cabin] = stations[i], end = i === 0 || i === last ? 0.86 : i === 1 || i === last - 1 ? 0.96 : 1, w = wide * end, b = Math.min(belt, top - 0.03);
    return [new Vector3(x * (i === 0 || i === last ? 0.985 : 1), foot, w * 0.94), new Vector3(x, foot + (b - foot) * 0.5, w), new Vector3(x, b, w * 0.965), new Vector3(x, top - 0.02, cabin ? roof + (wide - roof) * (kind === 'bus' ? 0.6 : 0.22) : w * 0.86), new Vector3(x, top + (cabin ? 0.035 : 0.02), 0)];
  };
  const quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color, flip: boolean) => { if (flip) { m.tri([a, c, b], [color, color, color]); m.tri([a, d, c], [color, color, color]); } else { m.tri([a, b, c], [color, color, color]); m.tri([a, c, d], [color, color, color]); } };
  const other = (v: Vector3) => new Vector3(v.x, v.y, -v.z);
  for (let i = 0; i < last; i++) {
    const p = slice(i), q = slice(i + 1), up = stations[i][2], next = stations[i + 1][2];
    for (let k = 0; k < 4; k++) {
      // Glass down the sides of the cabin, and in front and behind where it slopes.
      const pane = (k === 2 && (up || next)) || (k === 3 && up !== next && kind !== 'bus') || (k === 3 && up && next && stations[i][1] - stations[i + 1][1] > 0.1), color = pane ? glass : k === 0 ? paint.clone().multiplyScalar(0.72) : paint;
      quad(p[k], q[k], q[k + 1], p[k + 1], color, true);
      quad(other(p[k]), other(q[k]), other(q[k + 1]), other(p[k + 1]), color, false);
    }
    quad(p[0], q[0], other(q[0]), other(p[0]), dark, false);
    if (far || !(up && next)) continue;
    // Pillars, so the side is windows and not one sheet.
    const posts = kind === 'bus' ? 11 : kind === 'van' ? 3 : 2;
    for (let n = 0; n <= posts; n++) for (const s of [1, -1]) {
      const t = n / posts, a = p[2].clone().lerp(q[2], t), b = p[3].clone().lerp(q[3], t);
      a.z = (a.z + 0.006) * s; b.z = (b.z + 0.006) * s;
      m.tube(a, b, 0.034, 0.03, 4, paint);
    }
  }
  // The ends.
  for (const i of [0, last]) { const p = slice(i), c = new Vector3(p[0].x, (foot + p[4].y) / 2, 0); for (const [a, b] of [[1, -1], [-1, 1]]) { const l = p[0].clone(), r = p[0].clone(); l.z *= a; r.z *= b; m.tri([l, r, c], [paint, paint, paint]); } for (let k = 0; k < 4; k++) for (const s of [1, -1]) { const a = p[k].clone(), b = p[k + 1].clone(); a.z *= s; b.z *= s; const f = (s > 0) === (i === 0) ? [c, b, a] : [c, a, b]; m.tri(f as [Vector3, Vector3, Vector3], [paint, paint, paint]); } }
  const x0 = stations[0][0], x1 = stations[last][0];
  for (const [x, y] of [[x0 - 0.03, foot + 0.12], [x1 + 0.03, foot + 0.1]]) box(m, [x, y, 0], [0.12, 0.17, wide * 1.82], burnt ? 0x17100d : 0x46494b);
  if (!far && !burnt) for (const s of [1, -1]) { box(m, [x1 - 0.02, foot + 0.33, s * wide * 0.62], [0.09, 0.13, 0.3], 0xc9c7b8); box(m, [x0 + 0.02, foot + 0.4, s * wide * 0.68], [0.08, 0.14, 0.24], 0x6b1712); }
  for (const x of wheels) for (const s of [1, -1]) {
    // A dark arch, and most of a wheel under it.
    m.tube(new Vector3(x, wheel + 0.02, s * (wide - 0.22)), new Vector3(x, wheel + 0.02, s * (wide + 0.004)), wheel + 0.07, wheel + 0.07, far ? 7 : 14, dark);
    m.tube(new Vector3(x, wheel + 0.02, s * (wide + 0.004)), new Vector3(x, wheel + 0.02, s * (wide + 0.0045)), wheel + 0.07, 0.001, far ? 7 : 14, dark);
    if (burnt) continue;
    m.tube(new Vector3(x, wheel - 0.02, s * (wide - 0.2)), new Vector3(x, wheel - 0.02, s * (wide + 0.03)), wheel, wheel, far ? 7 : 14, RUBBER);
    m.tube(new Vector3(x, wheel - 0.02, s * (wide + 0.03)), new Vector3(x, wheel - 0.02, s * (wide + 0.031)), wheel, wheel * 0.58, far ? 7 : 14, RUBBER);
    m.tube(new Vector3(x, wheel - 0.02, s * (wide + 0.022)), new Vector3(x, wheel - 0.02, s * (wide + 0.024)), wheel * 0.58, 0.001, far ? 7 : 12, new Color(0x6d7072));
  }
  // A door left standing open.
  if (!burnt && kind !== 'bus' && rng() < 0.6) {
    const s = rng() < 0.5 ? 1 : -1, hinge = stations.findIndex((q) => q[2]) + 1, x = stations[hinge][0] + 0.25, a = 0.9 + rng() * 0.35, L = 0.95;
    const p = (l: number, y: number, t = 0) => new Vector3(x - Math.cos(a) * l + Math.sin(a) * t, y, s * (wide + Math.sin(a) * l + Math.cos(a) * t));
    for (const [y0, y1, c] of [[foot + 0.06, belt, paint], [belt, belt + 0.36, glass]] as const) { quad(p(0, y0), p(L, y0), p(L, y1), p(0, y1), c, false); quad(p(0, y0, -0.05), p(L, y0, -0.05), p(L, y1, -0.05), p(0, y1, -0.05), dark, true); }
  }
  // Snow banked against it all round, deeper on one side.
  const n = far ? 12 : 30, lee = rng() * 6.28, edge = (i: number, out: number): Vector3 => {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = Math.max(Math.abs(c), Math.abs(s)) ** 0.55, deep = 0.14 + 0.2 * (0.5 + 0.5 * Math.cos(t - lee)) + 0.05 * Math.sin(i * 2.7);
    return new Vector3((c / k) * (x1 + 0.02 + out * 0.9), out > 0 ? -0.25 : foot + deep - 0.1, (s / k) * (wide + 0.0 + out));
  };
  for (let i = 0; i < n; i++) { const a = edge(i, -0.03), b = edge(i + 1, -0.03), c = edge(i + 1, 0.62), d = edge(i, 0.62); quad(a, b, c, d, SNOW, false); }
  return m.build();
}

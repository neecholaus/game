import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { box } from './goods';
import { MeshBuilder } from './MeshBuilder';

const STEEL = 0x74787b, TAR = new Color(0x3a2f27);

/** Four metres of rail on two posts, some of it bent. */
export function buildGuardrail(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), sag = (rng() - 0.3) * 0.22, bend = (rng() - 0.5) * 0.3, at = (t: number, y: number) => new Vector3((t - 0.5) * 4, y - sag * Math.sin(t * Math.PI), bend * Math.sin(t * Math.PI));
  for (const t of [0.12, 0.88]) box(m, [(t - 0.5) * 4, 0.28, 0.08], [0.1, 0.95, 0.14], 0x5a4a3a);
  for (let i = 0; i < 6; i++) for (const y of [0.55, 0.69]) m.tube(at(i / 6, y), at((i + 1) / 6, y), 0.055, 0.055, 6, new Color(STEEL));
  return m.build();
}
/** A tarred pole with one crosspiece and what is left of the wire. */
export function buildPole(rng: Rng, far: boolean, down: boolean): BufferGeometry {
  const m = new MeshBuilder(), lean = (rng() - 0.5) * 0.26, tilt = (rng() - 0.5) * 0.26, H = 8.4, top = down ? new Vector3(1.1, 0.3, H * 0.98) : new Vector3(Math.sin(lean) * H, H, Math.sin(tilt) * H), foot = new Vector3(0, down ? 0.35 : -0.5, 0);
  if (down) m.tube(new Vector3(0, -0.4, 0), new Vector3(0.04, 0.75, 0.05), 0.15, 0.13, 7, TAR);
  m.tube(foot, top, 0.15, 0.1, far ? 4 : 8, TAR);
  const along = top.clone().sub(foot).normalize(), cross = new Vector3(0, down ? 0.25 : 0, down ? 0 : 1).addScaledVector(new Vector3(down ? 1 : 0, 0, 0), 1).normalize(), beam = foot.clone().lerp(top, 0.93), a = beam.clone().addScaledVector(cross, -1.1), b = beam.clone().addScaledVector(cross, 1.1);
  m.tube(a, b, 0.07, 0.07, 4, TAR);
  if (far) return m.build();
  for (const t of [0.04, 0.35, 0.65, 0.96]) { const p = a.clone().lerp(b, t); m.tube(p, p.clone().addScaledVector(along, 0.2), 0.035, 0.028, 6, new Color(0x7f8c86)); }
  if (!down) { let p = a.clone(); for (let i = 1; i <= 7; i++) { const q = new Vector3(a.x + 0.5 * Math.sin(i * 0.6), a.y - (i / 7) * H * 0.8, a.z - 0.12 * i); m.tube(p, q, 0.012, 0.012, 3, new Color(0x17181a)); p = q; } }
  return m.build();
}
/** Its face looks along -X. */
export function buildSign(_: Rng, diamond: boolean): BufferGeometry {
  const m = new MeshBuilder(), wood = 0x5a4a3a, color = new Color(diamond ? 0xb98a1c : 0x1f4b36), back = new Color(0x6d7073), pale = new Color(0xbfc3bb);
  const face = (points: [number, number][], x: number, c: Color, flip: boolean) => { for (let i = 1; i < points.length - 1; i++) { const p = [points[0], points[i], points[i + 1]].map(([z, y]) => new Vector3(x, y, z)) as [Vector3, Vector3, Vector3]; if (flip) p.reverse(); m.tri(p, [c, c, c]); } };
  if (diamond) {
    box(m, [0.05, 0.9, 0], [0.09, 2.4, 0.09], wood);
    const d = (r: number): [number, number][] => [[0, 1.95 - r], [r, 1.95], [0, 1.95 + r], [-r, 1.95]];
    face(d(0.52), -0.01, color, false); face(d(0.52), 0.0, back, true);
    // A bend, or a bridge: too scoured to say.
    m.tube(new Vector3(-0.015, 1.72, 0.06), new Vector3(-0.015, 1.98, -0.03), 0.028, 0.028, 4, new Color(0x17130a)); m.tube(new Vector3(-0.015, 1.98, -0.03), new Vector3(-0.015, 2.18, 0.09), 0.028, 0.02, 4, new Color(0x17130a));
  } else {
    for (const s of [-1, 1]) box(m, [0.06, 1.1, s * 1.05], [0.11, 3.1, 0.11], wood);
    const r = (h: number, w: number, y: number): [number, number][] => [[-w, y - h], [w, y - h], [w, y + h], [-w, y + h]];
    face(r(0.62, 1.5, 2.15), -0.01, pale, false); face(r(0.57, 1.45, 2.15), -0.014, color, false); face(r(0.62, 1.5, 2.15), 0, back, true);
    for (const [y, w, z] of [[2.4, 0.75, 0.35], [2.05, 0.95, 0.15], [1.8, 0.5, 0.6]]) face(r(0.055, w / 2 + 0.2, y).map(([a, b]) => [a + z - 0.4, b]), -0.018, pale, false);
  }
  return m.build();
}
/** The end of the bridge, reaching out over nothing along +X, with the next length of deck down on the ice. */
export function buildSpan(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), tar = 0x33353a, old = 0x7b7c7a;
  for (let i = 0; i < 7; i++) { const z = (i - 3) * 1.32, out = 1.4 + rng() * 2.2; box(m, [out / 2 - 1, -0.12, z], [out + 2, 0.16, 1.33], tar); box(m, [out / 2 - 1.1, -0.42, z], [out + 1.7, 0.44, 1.3], old); for (let k = 0; k < 2; k++) m.tube(new Vector3(out, -0.4, z + (k - 0.5) * 0.6), new Vector3(out + 0.35 + rng() * 0.5, -0.45 - rng() * 0.3, z + (k - 0.5) * 0.7), 0.014, 0.012, 4, new Color(0x5c3a26)); }
  box(m, [-0.6, -1.5, 0], [0.9, 2.2, 9], old);
  // Fallen, one edge still up against the bank.
  const p = (x: number, y: number, z: number) => new Vector3(1.6 + x * 0.93, -0.55 - x * 0.36 + y, z + x * 0.05), quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color) => { m.tri([a, b, c], [color, color, color]); m.tri([a, c, d], [color, color, color]); };
  for (let i = 0; i < 4; i++) { const x0 = i * 1.6, x1 = x0 + 1.55, w = 4 - i * 0.2 - rng() * 0.6, d = new Color(tar), g = new Color(old); quad(p(x0, 0, w), p(x1, 0, w - 0.2), p(x1, 0, -w), p(x0, 0, -w), d); quad(p(x0, -0.5, w), p(x0, 0, w), p(x0, 0, -w), p(x0, -0.5, -w), g); quad(p(x0, -0.5, w), p(x1, -0.5, w - 0.2), p(x1, 0, w - 0.2), p(x0, 0, w), g); quad(p(x1, -0.5, -w), p(x0, -0.5, -w), p(x0, 0, -w), p(x1, 0, -w), g); quad(p(x1, -0.5, w - 0.2), p(x1, -0.5, -w), p(x1, 0, -w), p(x1, 0, w - 0.2), g); }
  return m.build();
}

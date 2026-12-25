import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { lerp } from '../../core/math';
import { MeshBuilder } from './MeshBuilder';

const CLOTH = [0x5d6b45, 0xa5552a, 0x44606f, 0x9a855c], BAGS = [0x7a2f28, 0x2f4a5c, 0x4c5a35];
const HALF = 1.08, WIDE = 0.76, TALL = 1.12;

/** A two-pole ridge tent with its mouth at +X, or what the snow leaves of one. */
export function buildTent(rng: Rng, far: boolean, down: boolean): BufferGeometry {
  const m = new MeshBuilder(), cloth = new Color(CLOTH[Math.floor(rng() * CLOTH.length)]), dark = cloth.clone().multiplyScalar(0.62), wood = new Color(0x6b5a45), rope = new Color(0xb3aa92);
  const lean = rng() * 6, nu = far ? 4 : 14, nv = far ? 2 : 8;
  // Height of the ridge along it: a little slack between the poles, or fallen but for one end.
  const ridge = (u: number) => (down ? lerp(0.5 + 0.12 * Math.sin(lean), 0.13, Math.min(1, u * 1.5)) : TALL - 0.09 * Math.sin(Math.PI * u) - 0.05 * u * Math.sin(lean));
  const skin = (u: number, v: number, s: number): Vector3 => {
    const r = ridge(u), fold = down ? 0.05 * Math.sin(u * 17 + v * 5 + lean) * Math.sin(v * 7 + u * 4) + 0.09 * Math.sin(v * Math.PI) : -0.055 * Math.sin(v * Math.PI) * Math.sin(u * Math.PI) - 0.012 * Math.sin(u * 23 + lean) * v;
    return new Vector3(lerp(-HALF, HALF, u) + (down ? 0.05 * Math.sin(v * 6 + lean) : 0), Math.max(0.02, r * (1 - v) + fold), s * (WIDE * v + fold * 0.6) + (down ? 0.14 * Math.sin(u * 3 + lean) * (1 - v) : 0));
  };
  const sheet = (at: (a: number, b: number) => Vector3, na: number, nb: number, out: Vector3, color: Color) => {
    const e = 0.02, normal = (a: number, b: number) => { const n = at(Math.min(1, a + e), b).sub(at(Math.max(0, a - e), b)).cross(at(a, Math.min(1, b + e)).sub(at(a, Math.max(0, b - e)))).normalize(); return n.dot(out) < 0 ? n.negate() : n; };
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => ({ p: at(a / na, b / nb), n: normal(a / na, b / nb) }));
      for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]]) {
        const [p, q, r] = [c[a], c[b], c[d]], flip = q.p.clone().sub(p.p).cross(r.p.clone().sub(p.p)).dot(p.n) < 0, t = flip ? [p, r, q] : [p, q, r];
        m.tri([t[0].p, t[1].p, t[2].p], [color, color, color], [t[0].n, t[1].n, t[2].n]);
      }
    }
  };
  for (const s of [-1, 1]) sheet((u, v) => skin(u, v, s), nu, nv, new Vector3(0, 0.6, s), cloth);
  // The back is laced shut.
  sheet((a, b) => { const l = skin(0, b, -1), r = skin(0, b, 1); return l.lerp(r, a).add(new Vector3(-0.05 * Math.sin(a * Math.PI) * b, 0, 0)); }, 4, 4, new Vector3(-1, 0, 0), dark);
  if (down) return m.build();
  // The mouth: one side tied back, the other hanging loose.
  for (const s of [-1, 1]) {
    const open = s > 0 ? 0.3 : 0.62;
    sheet((a, b) => { const edge = skin(1, b, s); return new Vector3(HALF + 0.03 + 0.16 * a * b * Math.sin(a * 5 + s), edge.y + 0.01, edge.z * (1 - a * open)); }, 4, 5, new Vector3(1, 0, 0), dark);
  }
  if (far) return m.build();
  for (const x of [-HALF, HALF]) m.tube(new Vector3(x, 0, 0), new Vector3(x, TALL + 0.07, 0), 0.014, 0.012, 6, wood);
  // Ropes and pegs.
  for (const s of [-1, 1]) {
    const peg = new Vector3(s * (HALF + 0.75), 0.03, 0.12 * s);
    m.tube(new Vector3(s * HALF, TALL, 0), peg, 0.005, 0.005, 4, rope);
    m.tube(peg.clone().setY(-0.08), peg.clone().setY(0.12), 0.011, 0.014, 5, wood);
    for (const x of [-0.7, 0.7]) { const p = new Vector3(x, 0.03, s * (WIDE + 0.35)); m.tube(new Vector3(x, 0.3, s * (WIDE - 0.2)), p, 0.004, 0.004, 4, rope); m.tube(p.clone().setY(-0.08), p.clone().setY(0.1), 0.01, 0.013, 5, wood); }
  }
  // A groundsheet, and a sleeping bag somebody got out of quickly.
  const floor = new Color(0x2c2b28), bag = new Color(BAGS[Math.floor(rng() * BAGS.length)]);
  sheet((a, b) => new Vector3(lerp(-HALF, HALF + 0.12, a), 0.025, lerp(-WIDE, WIDE, b) * 0.94), 2, 2, new Vector3(0, 1, 0), floor);
  sheet((a, b) => { const w = 0.24 + 0.05 * Math.sin(a * 6 + lean); return new Vector3(lerp(-0.98, 0.72, a), 0.03 + 0.11 * Math.sin(b * Math.PI) ** 0.6 * (0.8 + 0.25 * Math.sin(a * 14 + lean)), -0.2 + w * (b * 2 - 1) + 0.07 * Math.sin(a * 5)); }, 12, 7, new Vector3(0, 1, 0), bag);
  return m.build();
}

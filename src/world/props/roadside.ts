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
/** A rural mailbox, its flag up and its door hanging. */
export function buildMailbox(_: Rng): BufferGeometry {
  const m = new MeshBuilder(), tin = new Color(0x8d9396), dark = new Color(0x1a1b1c);
  box(m, [0, 0.5, 0], [0.1, 1.3, 0.1], 0x5a4a3a); box(m, [0, 1.12, 0.06], [0.12, 0.04, 0.4], 0x5a4a3a);
  m.tube(new Vector3(0, 1.26, -0.2), new Vector3(0, 1.26, 0.3), 0.115, 0.115, 12, tin); box(m, [0, 1.19, 0.05], [0.23, 0.12, 0.5], tin);
  m.tube(new Vector3(0, 1.26, 0.3), new Vector3(0, 1.26, 0.301), 0.115, 0.001, 12, dark); m.tube(new Vector3(0, 1.26, -0.201), new Vector3(0, 1.26, -0.2), 0.001, 0.115, 12, tin);
  box(m, [0.01, 1.1, 0.36], [0.2, 0.012, 0.15], tin, 0.1); box(m, [0.125, 1.38, 0.05], [0.012, 0.2, 0.02], 0xa32a1c); box(m, [0.125, 1.46, 0.09], [0.012, 0.06, 0.1], 0xa32a1c);
  return m.build();
}
/** An old fence post marking the way, with a twist of wire. `mitten` puts a child's red one on top. */
export function buildTrailPost(rng: Rng, mitten = false): BufferGeometry {
  const m = new MeshBuilder(), wood = new Color(0x5d5044), h = mitten ? 1.05 : 1 + rng() * 0.25;
  m.tube(new Vector3(0, -0.3, 0), new Vector3(0.02, h, 0.01), 0.075, 0.062, 7, wood); m.tube(new Vector3(0.02, h, 0.01), new Vector3(0.02, h + 0.02, 0.01), 0.062, 0.001, 7, new Color(0x8c7d6c));
  let p = new Vector3(0.07, h * 0.7, 0); for (let i = 1; i < 9; i++) { const a = i * 1.1, q = new Vector3(Math.cos(a) * (0.075 + i * 0.012), h * 0.7 - i * 0.03, Math.sin(a) * (0.075 + i * 0.012)); m.tube(p, q, 0.005, 0.005, 3, new Color(0x3d3a38)); p = q; }
  if (mitten) { const red = new Color(0xb8291c); m.tube(new Vector3(0.02, h - 0.1, 0.01), new Vector3(0.02, h + 0.1, 0.01), 0.078, 0.06, 9, red); m.tube(new Vector3(0.02, h + 0.1, 0.01), new Vector3(0.02, h + 0.135, 0.01), 0.06, 0.02, 9, red); m.tube(new Vector3(0.07, h - 0.02, 0.01), new Vector3(0.13, h + 0.06, 0.01), 0.026, 0.02, 7, red); m.tube(new Vector3(0.02, h - 0.12, 0.01), new Vector3(0.02, h - 0.08, 0.01), 0.083, 0.083, 9, new Color(0xe0d6c4)); }
  return m.build();
}
/** A dead trunk with a pale mark cut into it at head height. */
export function buildBlaze(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), bark = new Color(0x3f352c), pale = new Color(0xd9b98a), h = 2.7 + rng() * 0.8, cut = new Color(0xa9835a);
  m.tube(new Vector3(0, -0.3, 0), new Vector3(0.05, h, 0.03), 0.17, 0.12, 9, bark); for (let i = 0; i < 5; i++) { const a = rng() * 6.28, y = h * (0.5 + rng() * 0.45); m.tube(new Vector3(0, y, 0), new Vector3(Math.cos(a) * 0.5, y + 0.12, Math.sin(a) * 0.5), 0.025, 0.008, 4, bark); }
  for (const s of [-1, 1]) { box(m, [0.02, 1.58, s * 0.142], [0.12, 0.3, 0.03], pale); box(m, [0.02, 1.76, s * 0.142], [0.11, 0.04, 0.032], cut); }
  m.tube(new Vector3(0.05, h, 0.03), new Vector3(0.05, h + 0.14, 0.03), 0.12, 0.02, 8, cut);
  return m.build();
}
/** Two and a half metres of rail fence. In the broken one a rail hangs down. */
export function buildFence(rng: Rng, _far: boolean, variant = 0): BufferGeometry {
  const m = new MeshBuilder(), wood = new Color(0x574a3e);
  for (const x of [-1.2, 1.2]) m.tube(new Vector3(x, -0.3, 0), new Vector3(x + (rng() - 0.5) * 0.1, 1.15, 0), 0.07, 0.06, 7, wood);
  for (const y of [0.45, 0.92]) { const low = variant && y > 0.6 ? 0.55 : 0; m.tube(new Vector3(-1.25, y, 0.05), new Vector3(1.25, y - low + (rng() - 0.5) * 0.08, 0.05), 0.045, 0.045, 6, wood); }
  return m.build();
}
/** A hunter's hide: poles, a sheet of old canvas on three sides, a bench. The open side looks along +Z. */
export function buildBlind(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder(), pole = new Color(0x5a4c3d), canvas = new Color(0x59604a), inner = new Color(0x3c4133), snow = new Color(0xd4deea), c = (x: number, z: number, y: number) => new Vector3(x, y, z);
  for (const [x, z] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) m.tube(c(x, z, -0.3), c(x * 1.02, z, z > 0 ? 1.95 : 1.6), 0.05, 0.04, 6, pole);
  const wall = (a: Vector3, b: Vector3, h0: number, h1: number) => { const n = far ? 1 : 6; for (let i = 0; i < n; i++) { const at = (t: number, up: boolean) => { const p = a.clone().lerp(b, t), sag = Math.sin(t * Math.PI) * 0.1; p.y = up ? h0 + (h1 - h0) * t - sag : 0.05 + 0.03 * Math.sin(t * 9); return p; }, p0 = at(i / n, false), p1 = at((i + 1) / n, false), p2 = at((i + 1) / n, true), p3 = at(i / n, true), k = canvas.clone().multiplyScalar(0.85 + rng() * 0.3); m.tri([p0, p1, p2], [k, k, k]); m.tri([p0, p2, p3], [k, k, k]); m.tri([p0, p2, p1], [inner, inner, inner]); m.tri([p0, p3, p2], [inner, inner, inner]); } };
  wall(c(-1.1, 0.8, 0), c(-1.1, -0.8, 0), 1.5, 1.5); wall(c(-1.1, -0.8, 0), c(1.1, -0.8, 0), 1.5, 1.5); wall(c(1.1, -0.8, 0), c(1.1, 0.8, 0), 1.5, 1.5); wall(c(1.1, 0.8, 0), c(-1.1, 0.8, 0), 0.75, 0.75);
  const r = [c(-1.35, -1, 1.55), c(1.35, -1, 1.55), c(1.35, 1.1, 2), c(-1.35, 1.1, 2)], q = r.map((p) => p.clone().setY(p.y + 0.09)); m.tri([r[0], r[1], r[2]], [inner, inner, inner]); m.tri([r[0], r[2], r[3]], [inner, inner, inner]); m.tri([q[0], q[2], q[1]], [snow, snow, snow]); m.tri([q[0], q[3], q[2]], [snow, snow, snow]);
  for (let i = 0; i < 4; i++) { const a = r[i], b = r[(i + 1) % 4], d = q[(i + 1) % 4], e = q[i]; m.tri([a, b, d], [snow, snow, snow]); m.tri([a, d, e], [snow, snow, snow]); m.tri([a, d, b], [snow, snow, snow]); m.tri([a, e, d], [snow, snow, snow]); }
  box(m, [0, 0.42, -0.45], [1.7, 0.05, 0.3], 0x6a5846); for (const x of [-0.7, 0.7]) box(m, [x, 0.2, -0.45], [0.06, 0.4, 0.24], 0x5a4a3a);
  return m.build();
}
/** A box trailer with its nose at +X, sunk on its back wheels, one door ajar. `cab` is the tractor, folded against it. */
export function buildTrailer(rng: Rng, far: boolean, inside = false): BufferGeometry {
  const m = new MeshBuilder(), out = new Color(0x8e9290), rust = new Color(0x6d4a35), black = new Color(0x0b0b0c), floor = new Color(0x2a211a), snow = new Color(0xcfdae8), L = 5, W = 1.28, H = 2.75;
  const q = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, k: Color, back: Color) => { if (!inside) { m.tri([a, b, c], [k, k, k]); m.tri([a, c, d], [k, k, k]); return; } const s = 0.03, n = b.clone().sub(a).cross(c.clone().sub(a)).normalize().multiplyScalar(-s), [e, f, g, h] = [a, b, c, d].map((p) => p.clone().add(n)); m.tri([e, g, f], [back, back, back]); m.tri([e, h, g], [back, back, back]); };
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z), n = far ? 1 : 12;
  for (let i = 0; i < n; i++) {
    const a = -L + (i * 2 * L) / n, b = a + (2 * L) / n, k = (rng() < 0.18 ? rust : out).clone().multiplyScalar(0.8 + rng() * 0.25);
    q(v(a, 0, W), v(b, 0, W), v(b, H, W), v(a, H, W), k, black); q(v(b, 0, -W), v(a, 0, -W), v(a, H, -W), v(b, H, -W), k, black);
    if (!far && !inside) for (const s of [1, -1]) box(m, [a, H / 2, s * (W + 0.015)], [0.05, H, 0.03], 0x5f6361);
    q(v(a, H, W), v(b, H, W), v(b, H, -W), v(a, H, -W), snow, black);
  }
  q(v(L, 0, W), v(L, 0, -W), v(L, H, -W), v(L, H, W), out, black);
  if (inside) m.tri([v(-L, 0.09, W), v(L, 0.09, W), v(L, 0.09, -W)], [floor, floor, floor]); if (inside) m.tri([v(-L, 0.09, W), v(L, 0.09, -W), v(-L, 0.09, -W)], [floor, floor, floor]);
  // The doors: one shut, one swung right back against the side.
  q(v(-L, 0, 0), v(-L, 0, W), v(-L, H, W), v(-L, H, 0), rust.clone().multiplyScalar(1.1), black);
  const o = v(-L - 0.95, 0, -W - 0.75); q(v(-L, 0, -W), v(o.x, 0, o.z), v(o.x, H, o.z), v(-L, H, -W), out, black);
  if (inside) return m.build();
  for (const z of [0.25, 1.05]) m.tube(v(-L - 0.04, 0.1, z), v(-L - 0.04, H - 0.1, z), 0.02, 0.02, 5, new Color(0x3b3d3e));
  for (const s of [1, -1]) box(m, [-L - 0.03, 0.12, s * 1.1], [0.06, 0.12, 0.26], 0x6b1712);
  box(m, [0, H + 0.08, 0], [2 * L - 0.1, 0.14, 2 * W - 0.15], snow);
  // Wheels stand proud at the sides where it has sunk between them.
  for (const x of [-3.7, -2.6]) for (const s of [1, -1]) m.tube(v(x, 0.35, s * (W + 0.02)), v(x, 0.35, s * (W + 0.3)), 0.48, 0.44, far ? 7 : 14, new Color(0x15161a));
  return m.build();
}
/** The front of the truck: a square cab with its lamps out. Nose at +X. */
export function buildTractor(_: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder(), paint = 0x2f4a3c, dark = 0x17181a;
  box(m, [-0.6, 0.62, 0], [4.6, 0.26, 1], dark); box(m, [0.5, 1.75, 0], [1.7, 2.1, 2.3], paint); box(m, [1.75, 1.2, 0], [1.1, 1.05, 1.9], paint); box(m, [2.34, 1.15, 0], [0.06, 0.8, 1.3], 0x8b8f92);
  box(m, [1.36, 2.2, 0], [0.05, 0.75, 2], 0x10151a); for (const s of [1, -1]) box(m, [0.6, 2.2, s * 1.16], [1, 0.65, 0.03], 0x10151a);
  box(m, [0.5, 2.86, 0], [1.75, 0.14, 2.3], 0xcfdae8); box(m, [1.8, 1.77, 0], [1.1, 0.1, 1.85], 0xcfdae8); box(m, [2.42, 0.62, 0], [0.12, 0.26, 2.3], 0x74787b);
  for (const [x, w] of [[1.7, 0.26], [-1.4, 0.4], [-2.4, 0.4]]) for (const s of [1, -1]) m.tube(new Vector3(x, 0.45, s * 0.8), new Vector3(x, 0.45, s * (0.8 + w)), 0.48, 0.46, far ? 7 : 14, new Color(0x15161a));
  for (const s of [1, -1]) m.tube(new Vector3(-0.5, 0.9, s * 1.05), new Vector3(-0.5, 3.3, s * 1.05), 0.07, 0.07, 7, new Color(0x8b8f92));
  return m.build();
}
/** Suitcases set in a ring, to sit on. The fire in the middle is another prop. */
export function buildCases(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), hues = [0x6b3f2a, 0x31485c, 0x74312c, 0x4d5340, 0x8a7348, 0x2b2c30], n = 6;
  for (let i = 0; i < n; i++) {
    if (i === 4) continue;
    const a = (i / n) * 6.28 + (rng() - 0.5) * 0.3, r = 1.45 + rng() * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.6 + rng() * 0.25, turn = Math.PI / 2 - a + (rng() - 0.5) * 0.4;
    box(m, [x, 0.15, z], [w, 0.34, 0.42], hues[i], turn); box(m, [x, 0.325, z], [w * 0.92, 0.03, 0.36], 0xcfdae8, turn);
    for (const s of [-1, 1]) box(m, [x + Math.cos(turn) * s * w * 0.28, 0.16, z - Math.sin(turn) * s * w * 0.28], [0.04, 0.35, 0.435], 0x2a211b, turn);
  }
  // One was somebody small's, and has a blanket folded on it.
  box(m, [0.15, 0.1, -1.95], [0.36, 0.22, 0.26], 0xb2573f, 0.4); box(m, [0.15, 0.24, -1.95], [0.32, 0.06, 0.24], 0x8fa4b5, 0.5);
  return m.build();
}
/** A lead tied to a post, its clip on the snow, and a tin bowl. The collar has been undone, not broken. */
export function buildLeash(_: Rng): BufferGeometry {
  const m = new MeshBuilder(), red = new Color(0xa8291d); let p = new Vector3(0, 0.55, 0);
  m.tube(new Vector3(0, -0.3, 0), new Vector3(0, 0.85, 0), 0.05, 0.05, 6, new Color(0x5a4a3a)); m.tube(new Vector3(0, 0.52, 0), new Vector3(0, 0.6, 0), 0.062, 0.062, 7, red);
  for (let i = 1; i <= 14; i++) { const q = new Vector3(i * 0.09, Math.max(0.025, 0.55 - i * 0.12), Math.sin(i * 0.7) * 0.12); m.tube(p, q, 0.011, 0.011, 4, red); p = q; }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 5.4, b = ((i + 1) / 12) * 5.4; m.tube(new Vector3(1.38 + Math.cos(a) * 0.09, 0.03, Math.sin(a) * 0.09), new Vector3(1.38 + Math.cos(b) * 0.09, 0.03, Math.sin(b) * 0.09), 0.014, 0.014, 4, new Color(0x2b2320)); }
  m.tube(new Vector3(0.75, 0, 0.5), new Vector3(0.75, 0.07, 0.5), 0.1, 0.13, 12, new Color(0x9aa0a2)); m.tube(new Vector3(0.75, 0.069, 0.5), new Vector3(0.75, 0.07, 0.5), 0.115, 0.001, 12, new Color(0xdfe9f4));
  return m.build();
}
/** Laid over a sedan: white ribbon from the roof to the nose, and a string of tins behind. */
export function buildWedding(_: Rng): BufferGeometry {
  const m = new MeshBuilder(), white = new Color(0xe9e4da), tin = new Color(0x9aa0a2);
  for (const s of [1, -1]) { const pts = [[0.35, 1.5, 0.55], [1.02, 1.05, 0.5], [2, 0.92, 0.18], [2.27, 0.72, 0]].map(([x, y, z]) => new Vector3(x, y, z * s)); for (let i = 0; i < 3; i++) m.tube(pts[i], pts[i + 1], 0.022, 0.022, 4, white); }
  for (const s of [1, -1]) { m.tube(new Vector3(2.27, 0.74, 0), new Vector3(2.29, 0.88, 0.17 * s), 0.02, 0.05, 5, white); m.tube(new Vector3(2.27, 0.72, 0), new Vector3(2.29, 0.5, 0.12 * s), 0.02, 0.03, 5, white); }
  let p = new Vector3(-2.28, 0.35, 0.2); for (let i = 1; i <= 5; i++) { const q = new Vector3(-2.28 - i * 0.3, 0.06, 0.2 + Math.sin(i * 1.7) * 0.22); m.tube(p, q, 0.006, 0.006, 3, white); m.tube(q, new Vector3(q.x - 0.1, 0.06, q.z + 0.05), 0.045, 0.045, 8, tin); p = q; }
  return m.build();
}

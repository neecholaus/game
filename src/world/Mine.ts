import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { createRng } from '../core/random';
import { MeshBuilder } from './props/MeshBuilder';
import { box } from './props/goods';
import { MINE, type Landmark } from './landmarks';
import type { World } from './World';

const { long, half, turnOff, deep, high, back, left, right } = MINE;
const ROCK = new Color(0x77736e), DARK = new Color(0x2b2826), SNOW = new Color(0xc6d2e2), WOOD = 0x4a3a2b;

/** How high the heap over the tunnel stands. `a` is into the hill, `b` across it. */
function heap(a: number, b: number, rough: (a: number, b: number) => number): number {
  const edge = Math.min((b + left) / 3.6, (right - b) / 3.6, (back - a) / 4.5, 1), up = Math.max(0, edge);
  return up <= 0 ? -0.6 : -0.6 + (up * (2 - up)) * (5.1 + 0.9 * Math.sin(a * 0.21 + 1) + 0.8 * Math.sin(b * 0.4)) + rough(a, b) * 1.3 * Math.min(1, up * 2);
}

/** The old mine: a heap of rock against a hill with one way in, a tunnel, and a passage off it. Its walls are props; this is how it looks, and what being in there means. */
export class Mine {
  readonly object = new Group();
  private site: Landmark | null = null;
  private floor = 0;
  private met = false;
  private drip = 3;
  /** Water, or something, further in. */
  onDrip: (at: { x: number; z: number }) => void = () => {};
  /** He has gone past the side passage. */
  onPass: (corner: { x: number; z: number }) => void = () => {};

  enter(world: World): void {
    this.object.clear(); this.met = false;
    const s = (this.site = world.gen.landmarks.find((l) => l.id === 'mine') ?? null);
    if (!s) return;
    this.floor = s.level!;
    this.build(createRng(world.gen.seed ^ 0x3199));
    this.object.position.set(s.x, this.floor, s.z);
    this.object.rotation.y = s.rotation;
  }
  private build(rng: () => number): void {
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z), bumps = Array.from({ length: 900 }, () => rng() - 0.5), rough = (a: number, b: number) => bumps[(((Math.round(a) + 5) * 31 + Math.round(b) + 40) % 900 + 900) % 900];
    // The heap, and its face with the way in left open.
    const pos: number[] = [], col: number[] = [], face = (p: Vector3, q: Vector3, r: Vector3) => {
      const up = Math.abs(q.clone().sub(p).cross(r.clone().sub(p)).normalize().y), k = up > 0.62 ? SNOW : ROCK.clone().lerp(SNOW, Math.max(0, up - 0.45) * 2).multiplyScalar(0.8 + rng() * 0.35);
      for (const o of [p, q, r]) { pos.push(o.x, o.y, o.z); col.push(k.r, k.g, k.b); }
    };
    const at = (a: number, b: number) => v(a + (a > 0 ? rough(b, a) * 0.4 : 0), heap(a, b, rough), b);
    for (let a = 0; a < back; a++) for (let b = -left; b < right; b++) { const p = at(a, b), q = at(a + 1, b), r = at(a + 1, b + 1), t = at(a, b + 1); face(p, t, r); face(p, r, q); }
    const cuts = [-left, -6, -5, -4, -3, -2, -half - 0.12, half + 0.12, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, right];
    for (let i = 0; i < cuts.length - 1; i++) { const b = cuts[i], c = cuts[i + 1], from = b < 0 && c > 0 ? high + 0.1 : -0.8, rows = b < 0 && c > 0 ? 2 : 6;
      // Broken ledges, leaning back towards the top; plain beside the timbers.
      const on = (z: number, f: number) => { const top = Math.max(from, heap(0, Math.round(z), rough)), free = Math.min(1, Math.max(0, (Math.abs(z) - half - 0.2) / 1.2)), n = Math.round(f * rows); return f >= 1 ? v(rough(z, 0) * 0.4 * 0, top, z) : v(-free * ((1 - f) * 1.1 + 0.35 + rough(Math.round(z) + n * 5, n) * 0.9), from + (top - from) * f + free * rough(n, Math.round(z)) * 0.35, z); };
      for (let n = 0; n < rows; n++) { const p = on(b, n / rows), q = on(c, n / rows), r = on(c, (n + 1) / rows), t = on(b, (n + 1) / rows); face(p, q, r); face(p, r, t); }
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals();
    const outside = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: DoubleSide })); outside.castShadow = outside.receiveShadow = true;

    // Rough rock within, one metre at a time.
    const m = new MeshBuilder(), quad = (p: Vector3, q: Vector3, r: Vector3, t: Vector3) => { const k = DARK.clone().multiplyScalar(0.75 + rng() * 0.5); m.tri([p, q, r], [k, k, k]); m.tri([p, r, t], [k, k, k]); };
    const jut = Array.from({ length: 200 }, () => rng() * 0.2), w = (n: number, s: number) => half + 0.02 + jut[(n * 7 + (s > 0 ? 3 : 90)) % 200];
    const passage = (length: number, put: (along: number, y: number, across: number) => Vector3, gap?: [number, number]) => {
      for (let i = 0; i < length; i++) {
        for (const s of [1, -1]) if (!gap || s < 0 || i < gap[0] || i >= gap[1]) for (const [y0, y1] of [[0, 1.2], [1.2, high]]) quad(put(i, y0, s * w(i, s)), put(i + 1, y0, s * w(i + 1, s)), put(i + 1, y1, s * w(i + 1, s) * (y1 > 2 ? 0.92 : 1)), put(i, y1, s * w(i, s) * (y1 > 2 ? 0.92 : 1)));
        quad(put(i, high - jut[i] * 0.6, -half - 0.2), put(i + 1, high - jut[i + 1] * 0.6, -half - 0.2), put(i + 1, high - jut[i + 1] * 0.6, half + 0.2), put(i, high - jut[i] * 0.6, half + 0.2));
        quad(put(i, 0.035, -half - 0.2), put(i + 1, 0.035, -half - 0.2), put(i + 1, 0.035, half + 0.2), put(i, 0.035, half + 0.2));
      }
      quad(put(length, 0, -half - 0.2), put(length, 0, half + 0.2), put(length, high, half + 0.2), put(length, high, -half - 0.2));
    };
    passage(long, (a, y, b) => v(a, y, b), [turnOff - half, turnOff + half]);
    passage(deep - half, (a, y, b) => v(turnOff + b, y, half + a));
    // Timber sets, one of them cracked through; rails, and a cart nobody emptied.
    const set = (a: number, b: number, across: boolean, bent = 0) => { const p = (u: number) => (across ? v(a + u, 0, b) : v(a, 0, b + u)); for (const s of [1, -1]) m.tube(p(s * (half - 0.08)), p(s * (half - 0.12)).setY(high - 0.12), 0.09, 0.08, 6, new Color(WOOD)); m.tube(p(-half).setY(high - 0.12), p(0).setY(high - 0.1 - bent), 0.1, 0.1, 6, new Color(WOOD)); m.tube(p(0).setY(high - 0.1 - bent), p(half).setY(high - 0.12), 0.1, 0.1, 6, new Color(WOOD)); };
    for (let a = 0.1; a < long; a += 3.2) if (Math.abs(a - turnOff) > half) set(a, 0, false, Math.abs(a - 6.5) < 0.5 ? 0.35 : 0);
    for (let b = half + 0.2; b < deep; b += 3) set(turnOff, b, true);
    for (const s of [1, -1]) box(m, [long / 2 - 2, 0.1, s * 0.36], [long + 1, 0.07, 0.05], 0x5a4638);
    for (let a = -4; a < long - 1; a += 0.8) box(m, [a, 0.05, 0], [0.16, 0.05, 1.05], 0x33291f);
    const c = long - 5.5; box(m, [c, 0.62, -0.6], [1.25, 0.62, 0.82], 0x54392a); box(m, [c, 0.95, -0.6], [1.05, 0.12, 0.62], 0x232120); for (const x of [-0.4, 0.4]) for (const s of [1, -1]) m.tube(v(c + x, 0.24, s * 0.34 - 0.6), v(c + x, 0.24, s * 0.4 - 0.6), 0.16, 0.16, 9, new Color(0x2a2c2e));
    // A frame of heavy timbers round the mouth.
    for (const s of [1, -1]) box(m, [-0.12, high / 2, s * (half + 0.12)], [0.3, high + 0.1, 0.28], WOOD); box(m, [-0.14, high + 0.16, 0], [0.36, 0.32, half * 2 + 0.9], WOOD); box(m, [-0.16, high + 0.36, 0], [0.38, 0.1, half * 2 + 0.85], 0xc6d2e2);
    // The headframe beside it, high enough to be made out from the far side of a valley.
    const f = (x: number, y: number, z: number) => v(MINE.frame[0] + x, y, MINE.frame[1] + z), post = new Color(WOOD), cap = new Color(0xc6d2e2);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.tube(f(x * 1.7, -0.5, z * 1.3), f(x * 0.7, 9, z * 0.6), 0.15, 0.11, 6, post, cap);
    for (const y of [2.6, 5.4, 8]) { const k = 1.7 - y * 0.111, l = 1.3 - y * 0.078; for (const s of [1, -1]) { m.tube(f(-k, y, s * l), f(k, y, s * l), 0.08, 0.08, 5, post, cap); m.tube(f(s * k, y, -l), f(s * k, y, l), 0.08, 0.08, 5, post, cap); m.tube(f(-k, y, s * l), f(k * 0.8, y + 2.2 > 9 ? 9 : y + 2.2, s * l * 0.8), 0.05, 0.05, 4, post); } }
    m.tube(f(3.6, -0.4, 0), f(0.6, 8.6, 0), 0.14, 0.12, 6, post, cap); box(m, [MINE.frame[0], 9.05, MINE.frame[1]], [1.9, 0.14, 1.6], 0xc6d2e2);
    for (let i = 0; i < 16; i++) { const p = (i / 16) * 6.283, q = ((i + 1) / 16) * 6.283; m.tube(f(Math.cos(p) * 0.95, 10 + Math.sin(p) * 0.95, 0), f(Math.cos(q) * 0.95, 10 + Math.sin(q) * 0.95, 0), 0.06, 0.06, 5, new Color(0x3a332e)); if (i % 4 === 0) m.tube(f(0, 10, 0), f(Math.cos(p) * 0.95, 10 + Math.sin(p) * 0.95, 0), 0.035, 0.035, 4, new Color(0x3a332e)); }
    const inside = new Mesh(m.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.97, side: DoubleSide })); inside.castShadow = inside.receiveShadow = true;
    this.object.add(outside, inside);
  }
  private along(x: number, z: number): [number, number] { const s = this.site!, dx = x - s.x, dz = z - s.z, c = Math.cos(s.rotation), n = Math.sin(s.rotation); return [dx * c - dz * n, dx * n + dz * c]; }
  private world(a: number, b: number): { x: number; z: number } { const s = this.site!; return { x: s.x + a * Math.cos(s.rotation) + b * Math.sin(s.rotation), z: s.z - a * Math.sin(s.rotation) + b * Math.cos(s.rotation) }; }
  private hollow(a: number, b: number, margin: number, mouth = 0): boolean { return (a > mouth && a < long - margin && Math.abs(b) < half - margin) || (Math.abs(a - turnOff) < half - margin && b > -half && b < deep - margin); }
  /** Is this point under the rock? */
  covers(x: number, z: number, margin = 0): boolean { if (!this.site) return false; const [a, b] = this.along(x, z); return this.hollow(a, b, margin); }
  /** May the camera be here? */
  within = (p: Vector3, margin: number): boolean => { const [a, b] = this.along(p.x, p.z); return p.y > this.floor + 0.1 && p.y < this.floor + high - margin * 0.6 && (this.hollow(a, b, margin * 0.5, -4) || (a <= 0.2 && a > -4)); };
  update(at: Vector3, dt: number): void {
    if (!this.site) return;
    const [a, b] = this.along(at.x, at.z);
    if (!this.hollow(a, b, 0)) return;
    if ((this.drip -= dt) <= 0) { this.drip = 2.5 + Math.random() * 6; this.onDrip(this.world(Math.min(long, a + 4 + Math.random() * 9), 0)); }
    if (!this.met && a > turnOff + half + 2.4) { this.met = true; this.onPass(this.world(turnOff, 0)); }
  }
}

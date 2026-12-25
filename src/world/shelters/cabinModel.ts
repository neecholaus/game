import { BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { createRng } from '../../core/random';
import { CLOUD_LIGHT_GLSL, NOISE_GLSL } from '../../render/glsl';
import { PAINT_FINISH, PAINT_WORLD_GLSL } from '../../render/paint';
import { shared } from '../../render/uniforms';
import { MeshBuilder } from '../props/MeshBuilder';
import { ceilingAt, type Layout, type Opening } from './layout';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const LOG = new Color(0x6b5039), PLANK = new Color(0x7d6147), DARK = new Color(0x4a3626), PALE = new Color(0xa98a62);
const SNOW = new Color(0.76, 0.82, 0.9), IRON = new Color(0x24252a), FUR = new Color(0x57473a), WOOL = new Color(0x6d2a22);
/** What a surface is made of, for the shader. */
const WOOD = 0, SNOWY = 1, METAL = 2, CLOTH = 3;

/** Boxes and logs whose grain always runs along them. */
class Carpentry extends MeshBuilder {
  /** A patch of snow, smooth across its corners. Wound to face the way its normals point. */
  snow(p: Vector3[], n: Vector3[]): void {
    const face = new Vector3().subVectors(p[1], p[0]).cross(new Vector3().subVectors(p[2], p[0]));
    const order = face.dot(n[0]) < 0 ? [0, 2, 1] : [0, 1, 2];
    const pick = <T>(list: T[]) => order.map((i) => list[i]) as [T, T, T];
    this.tri(pick(p), [SNOW, SNOW, SNOW], pick(n), order.flatMap((i) => [p[i].x, SNOWY, p[i].z]));
  }

  /** A box from its middle and full size. `axis` is the way the grain runs. */
  box(at: Vector3, size: Vector3, color: Color, stuff = WOOD, axis: 'x' | 'y' | 'z' = 'x', turn?: (p: Vector3) => Vector3): void {
    const offset = (at.x * 7.13 + at.y * 3.7 + at.z * 5.31) % 19;
    for (const n of [v(1, 0, 0), v(-1, 0, 0), v(0, 1, 0), v(0, -1, 0), v(0, 0, 1), v(0, 0, -1)]) {
      const a = n.y ? v(1, 0, 0) : v(0, 1, 0), b = new Vector3().crossVectors(n, a);
      const corner = (s: number, t: number) => n.clone().addScaledVector(a, s).addScaledVector(b, t).multiply(size).multiplyScalar(0.5).add(at);
      const c = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      const grain = c.map((p) => (axis === 'x' ? [p.x, p.y + p.z] : axis === 'y' ? [p.y, p.x + p.z] : [p.z, p.x + p.y]));
      const q = turn ? c.map(turn) : c;
      for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
        this.tri([q[i], q[j], q[k]], [color, color, color], undefined, [i, j, k].flatMap((m) => [grain[m][0] + offset, stuff, grain[m][1]]));
      }
    }
  }

  /** A round log with pale sawn ends. */
  log(a: Vector3, b: Vector3, r: number, color: Color, sides = 10, stuff = WOOD): void {
    const axis = new Vector3().subVectors(b, a), length = axis.length();
    axis.divideScalar(length);
    const u = Math.abs(axis.y) > 0.9 ? v(1, 0, 0) : v(0, 1, 0);
    u.cross(axis).normalize();
    const w = new Vector3().crossVectors(axis, u), offset = (a.x * 3.1 + a.y * 11.7 + a.z * 5.3) % 23;
    const out = (i: number) => new Vector3().addScaledVector(u, Math.cos((i / sides) * Math.PI * 2)).addScaledVector(w, Math.sin((i / sides) * Math.PI * 2));
    const end = stuff === WOOD ? PALE : color;
    for (let i = 0; i < sides; i++) {
      const n = out(i), m = out(i + 1);
      const p = a.clone().addScaledVector(n, r), q = a.clone().addScaledVector(m, r), s = b.clone().addScaledVector(n, r), t = b.clone().addScaledVector(m, r);
      const g = (along: number, k: number) => [along + offset, stuff, (k / sides) * r * 6.3];
      this.tri([p, q, s], [color, color, color], [n, m, n], [...g(0, i), ...g(0, i + 1), ...g(length, i)]);
      this.tri([q, t, s], [color, color, color], [m, m, n], [...g(0, i + 1), ...g(length, i + 1), ...g(length, i)]);
      for (const [c, x, y, d] of [[a, p, q, -1], [b, s, t, 1]] as const) {
        const f = axis.clone().multiplyScalar(d);
        this.tri(d > 0 ? [c, x, y] : [c, y, x], [end, end, end], [f, f, f], [0, stuff, 0, r, stuff, 0, r, stuff, r]);
      }
    }
  }
}

/** Turn a spot on a wall into a place in the cabin. `out` is away from the room. */
function onWall(l: Layout, wall: Opening['wall'], along: number, y: number, out = 0): Vector3 {
  if (wall === 'front') return v(along, y, l.halfZ + out);
  if (wall === 'back') return v(along, y, -l.halfZ - out);
  return wall === 'left' ? v(-l.halfX - out, y, along) : v(l.halfX + out, y, along);
}

function buildShell(l: Layout): BufferGeometry {
  const m = new Carpentry(), rng = createRng(4177);
  // Paint has gone from some logs more than others.
  const weather = createRng(913), worn = (c: Color) => (l.paint === undefined ? c : c.lerp(LOG, weather() ** 2 * 0.6));
  const r = l.wallThick / 2, course = 0.235, courses = Math.round((l.wallTop + l.step) / course);
  const shade = (c: Color, spread = 0.3) => c.clone().multiplyScalar(1 - spread / 2 + rng() * spread);
  const openings = [l.door, ...l.windows], timber = l.paint === undefined ? LOG : new Color(l.paint);
  /** Where the roof has fallen in. */
  const hole = l.ruined ? [l.halfX * 0.05, l.halfX * 0.86] : null;

  // Walls: logs laid in courses, notched past each other at the corners and cut away at the openings.
  if (l.walls === 'boards') boardWalls(m, l, timber, shade);
  else for (const wall of ['front', 'back', 'left', 'right'] as const) {
    const side = wall === 'left' || wall === 'right', half = side ? l.halfZ : l.halfX, lift = side ? course / 2 : 0;
    const gable = side ? Math.ceil((l.rise - 0.1) / course) : 0;
    for (let i = 0; i < courses + gable; i++) {
      const y = -l.step + course * (i + 0.5) + lift;
      const above = y + 0.07 - l.wallTop;
      const reach = above > 0 ? l.halfZ * (1 - above / l.rise) - 0.1 : half + 0.24 + rng() * 0.07;
      if (reach < 0.12) continue;
      let runs: [number, number][] = [[-reach, reach]];
      for (const o of openings) {
        if (o.wall !== wall || y < o.bottom - 0.05 || y > o.bottom + o.height + 0.05) continue;
        const a = o.along - o.width / 2, b = o.along + o.width / 2;
        runs = runs.flatMap(([p, q]): [number, number][] => (b < p || a > q ? [[p, q]] : [[p, a], [b, q]]));
      }
      // The tops of two walls have come down with the roof.
      if (l.ruined && (wall === 'front' || wall === 'right')) {
        const lost = i - (courses - 4) + rng() * 0.8;
        if (lost > 0) runs = runs.flatMap(([p, q]): [number, number][] => (wall === 'front' ? [[p, Math.min(q, l.halfX * (0.75 - lost * 0.2))]] : [[p, Math.min(q, l.halfZ * (0.5 - lost * 0.3))]]));
      }
      const color = worn(shade(timber));
      for (const [a, b] of runs) if (b - a > 0.05) m.log(onWall(l, wall, a, y), onWall(l, wall, b, y), r + 0.006, color);
    }
  }

  // Moss and boards behind the gable logs, so nothing shows between them and the roof.
  if (l.walls === 'logs') for (const s of l.ruined ? [-1] : [-1, 1]) {
    const x = s * (l.halfX - 0.03), low = l.wallTop - 0.1, n = v(s, 0, 0);
    const p = [v(x, low, -l.halfZ), v(x, low, l.halfZ), v(x, l.wallTop + l.rise + 0.04, 0)];
    m.tri([p[0], p[1], p[2]], [DARK, DARK, DARK], [n, n, n], p.flatMap((q) => [q.z, WOOD, q.y]));
  }

  // Frames round the openings.
  for (const o of openings) {
    const side = o.wall === 'left' || o.wall === 'right', deep = l.wallThick + 0.1, t = 0.07;
    const piece = (along: number, y: number, wide: number, tall: number, depth = deep, color = DARK) =>
      m.box(onWall(l, o.wall, along, y), side ? v(depth, tall, wide) : v(wide, tall, depth), shade(color, 0.15), WOOD, wide > tall ? (side ? 'z' : 'x') : 'y');
    const top = o.bottom + o.height;
    piece(o.along - o.width / 2 + t / 2, o.bottom + o.height / 2, t, o.height);
    piece(o.along + o.width / 2 - t / 2, o.bottom + o.height / 2, t, o.height);
    piece(o.along, top + 0.02, o.width + 0.22, 0.1, deep + 0.04);
    // Chinking where the logs above and below were cut to fit.
    if (l.walls === 'logs') {
      piece(o.along, top + 0.16, o.width + 0.1, 0.26, 0.12, LOG);
      if (o !== l.door) piece(o.along, o.bottom - 0.14, o.width + 0.1, 0.26, 0.12, LOG);
    }
    if (o === l.door) continue;
    if (l.unglazed) { piece(o.along, o.bottom, o.width + 0.12, 0.05, deep + 0.04); continue; }
    piece(o.along, o.bottom, o.width + 0.18, 0.06, deep + 0.12);
    piece(o.along, o.bottom + o.height / 2, o.width, 0.03, 0.04);
    piece(o.along, o.bottom + o.height / 2, 0.03, o.height, 0.04);
    // Snow settles on the sill.
    m.box(onWall(l, o.wall, o.along, o.bottom + 0.055, 0.18), side ? v(0.13, 0.05, o.width * 0.9) : v(o.width * 0.9, 0.05, 0.13), SNOW, SNOWY);
  }

  // Floorboards run away from the door.
  const board = 0.2, inner = l.halfX - 0.02;
  for (let x = -inner; x < inner - 0.01; x += board) m.box(v(x + board / 2, -0.03, 0), v(board - 0.008, 0.06, l.halfZ * 2 - 0.04), shade(PLANK, 0.35), WOOD, 'z');
  m.box(v(0, -0.07, 0), v(l.halfX * 2, 0.01, l.halfZ * 2), DARK, WOOD, 'z');
  m.box(v(l.door.along, -l.step / 2 - 0.02, l.halfZ + 0.5), v(Math.min(1.25, l.door.width + 0.15), 0.06, 0.44), shade(PLANK), WOOD, 'x');
  m.box(v(l.door.along, -0.03, l.halfZ), v(l.door.width, 0.06, 0.34), shade(DARK), WOOD, 'x');

  // Roof: rafters, boards, and a winter's worth of snow, pillowed towards the eaves.
  const slope = Math.atan2(l.rise, l.halfZ), run = (l.halfZ + l.eaves) / Math.cos(slope), wide = l.halfX + l.eaves;
  for (const s of [1, -1]) {
    // `down` is along the slope from the ridge, `up` out of it.
    const lay = (p: Vector3) => v(p.x, l.wallTop + l.rise - Math.sin(slope) * p.z + Math.cos(slope) * p.y, s * (Math.cos(slope) * p.z + Math.sin(slope) * p.y));
    const open = hole && s === 1 ? hole : null;
    for (let z = 0; z < run; z += 0.21) {
      const tone = shade(PLANK, 0.3);
      if (!open) { m.box(v(0, 0.03, z + 0.105), v(wide * 2, 0.04, 0.211), tone, WOOD, 'x', lay); continue; }
      // Boards broken off at all lengths round the gap.
      const a = open[0] - 0.3 + rng() * 0.6, b = open[1] - 0.3 + rng() * 0.5;
      m.box(v((a - wide) / 2, 0.03, z + 0.105), v(a + wide, 0.04, 0.211), tone, WOOD, 'x', lay);
      m.box(v((b + wide) / 2, 0.03, z + 0.105), v(wide - b, 0.04, 0.211), tone, WOOD, 'x', lay);
    }
    // Bark laid over the joints keeps the light out.
    if (!open) m.box(v(0, 0.056, run / 2), v(wide * 2 - 0.02, 0.012, run - 0.02), DARK, WOOD, 'x', lay);
    const step = (l.halfX - 0.7) / 2;
    for (let x = -l.halfX + 0.7; x <= l.halfX - 0.69; x += step) m.box(v(x, -0.04, run / 2 - 0.05), v(0.09, 0.12, run - 0.2), shade(DARK), WOOD, 'z', lay);
    const cols = 26, rows = 10, depth = (i: number, j: number) => {
      const a = (i / cols) * 2 - 1, b = j / rows;
      return 0.09 + 0.24 * (1 - Math.abs(a) ** 7) * (1 - Math.max(0, b * 1.02 - 0.02) ** 9) + 0.035 * Math.sin(i * 0.45 + s) * Math.sin(j * 0.6 + i * 0.2);
    };
    const at = (i: number, j: number) => {
      const lump = 0.05 * Math.sin(i * 0.8 + s * 2) + 0.02 * Math.sin(i * 1.9);
      return lay(v(((i / cols) * 2 - 1) * (wide + 0.04), 0.04 + (j < 0 || j > rows || i < 0 || i > cols ? 0 : depth(i, j)), (Math.min(1, Math.max(0, j / rows))) * (run + 0.06 + lump)));
    };
    const quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => {
      const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(d, a)).normalize();
      if (n.y < 0) n.negate();
      const g = [a.x, SNOWY, a.z];
      for (const corners of [[a, b, c], [a, c, d]] as [Vector3, Vector3, Vector3][]) m.tri(corners, [SNOW, SNOW, SNOW], [n, n, n], [...g, ...g, ...g]);
    };
    const normal = (i: number, j: number) => {
      const c = (n: number, most: number) => Math.min(most, Math.max(0, n));
      const n = new Vector3().subVectors(at(c(i + 1, cols), j), at(c(i - 1, cols), j)).cross(new Vector3().subVectors(at(i, c(j + 1, rows)), at(i, c(j - 1, rows)))).normalize();
      return n.y < 0 ? n.negate() : n;
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const across = ((i + 0.5) / cols * 2 - 1) * wide;
      if (open && across > open[0] - 0.15 && across < open[1]) continue;
      for (const c of [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]]) m.snow(c.map(([a, b]) => at(i + a, j + b)), c.map(([a, b]) => normal(i + a, j + b)));
    }
    // Close its edges down onto the boards.
    const low = (i: number, j: number) => at(i, j).addScaledVector(v(0, Math.cos(slope), s * Math.sin(slope)), -depth(i, j));
    for (let i = 0; i < cols; i++) quad(at(i, rows), at(i + 1, rows), low(i + 1, rows), low(i, rows));
    for (const i of [0, cols]) for (let j = 0; j < rows; j++) quad(at(i, j), at(i, j + 1), low(i, j + 1), low(i, j));
  }
  m.log(v(-wide + 0.05, l.wallTop + l.rise - 0.1, 0), v(wide - 0.05, l.wallTop + l.rise - 0.1, 0), 0.09, shade(LOG));
  // A tie beam or two to hang things from.
  if (l.halfX > 1.8) for (const x of [-l.halfX * 0.485, l.halfX * 0.485]) m.log(v(x, l.wallTop - 0.02, -l.halfZ), v(x, l.wallTop - 0.02, l.halfZ), 0.085, shade(LOG));

  // Snow drifted against the walls, except in front of the door.
  const drift = (a: Vector3, b: Vector3, out: Vector3) => {
    const n = Math.max(6, Math.round(a.distanceTo(b) * 3));
    for (let i = 0; i < n; i++) {
      const at = (k: number, up: number, away: number) => {
        const t = k / n, taper = Math.min(1, Math.min(t, 1 - t) * 6), h = (0.34 + 0.09 * Math.sin(k * 0.5 + a.x * 3) + 0.04 * Math.sin(k * 1.1)) * (3 * taper ** 2 - 2 * taper ** 3);
        return a.clone().lerp(b, t).addScaledVector(out, away * (0.55 + 0.45 * taper)).add(v(0, -l.step - 0.05 + up * h + 0.05 * up, 0));
      };
      const prof = [[1, 0], [0.62, 0.28], [0.22, 0.62], [0, 1.05]];
      for (let j = 0; j < 3; j++) {
        const [p, q, s, t] = [at(i, prof[j][0], prof[j][1]), at(i + 1, prof[j][0], prof[j][1]), at(i + 1, prof[j + 1][0], prof[j + 1][1]), at(i, prof[j + 1][0], prof[j + 1][1])];
        const lean = (k: number) => v(out.x * [0.6, 0.6, 0.4, 0][k], [0.8, 0.8, 0.92, 1][k], out.z * [0.6, 0.6, 0.4, 0][k]);
        m.snow([p, q, s], [lean(j), lean(j), lean(j + 1)]);
        m.snow([p, s, t], [lean(j), lean(j + 1), lean(j + 1)]);
      }
    }
  };
  const X = l.halfX + r - 0.03, Z = l.halfZ + r - 0.03, gap = l.door.width / 2 + 0.25;
  drift(v(-X, 0, -Z), v(X, 0, -Z), v(0, 0, -1));
  drift(v(-X, 0, -Z), v(-X, 0, Z), v(-1, 0, 0));
  drift(v(X, 0, -Z), v(X, 0, Z), v(1, 0, 0));
  if (l.door.along - gap > -X + 0.3) drift(v(-X, 0, Z), v(l.door.along - gap, 0, Z), v(0, 0, 1));
  if (l.door.along + gap < X - 0.3) drift(v(l.door.along + gap, 0, Z), v(X, 0, Z), v(0, 0, 1));

  if (hole) {
    // Snow heaped on the floor under the gap, with a rafter and some boards lying in it.
    const cx = (hole[0] + hole[1]) / 2, cz = l.halfZ * 0.42, n = 12, sx = l.halfX * 0.52, sz = l.halfZ * 0.5;
    const at = (i: number, j: number) => { const a = (i / n) * 2 - 1, b = (j / n) * 2 - 1; return v(cx + a * sx, -0.02 + 0.62 * Math.max(0, 1 - a * a) ** 1.3 * Math.max(0, 1 - b * b) ** 1.3 * (0.85 + 0.15 * Math.sin(i * 1.7 + j)), cz + b * sz); };
    const up = (i: number, j: number) => { const e = (a: number) => Math.min(n, Math.max(0, a)); const t = new Vector3().subVectors(at(e(i + 1), j), at(e(i - 1), j)).cross(new Vector3().subVectors(at(i, e(j + 1)), at(i, e(j - 1)))).normalize(); return t.y < 0 ? t.negate() : t; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const c of [[[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 1], [0, 1]]]) m.snow(c.map(([a, b]) => at(i + a, j + b)), c.map(([a, b]) => up(i + a, j + b)));
    m.log(v(cx - 0.9, 0.05, cz + 0.9), v(cx + 0.7, 1.55, cz - 0.8), 0.07, shade(LOG), 8);
    for (let i = 0; i < 6; i++) {
      const a = rng() * 3, px = cx + (rng() - 0.5) * 2, pz = cz + (rng() - 0.5) * 1.6, tip = 0.15 + rng() * 0.45;
      m.box(v(0, 0, 0), v(1.1 + rng() * 0.6, 0.03, 0.2), shade(PLANK, 0.4), WOOD, 'x', (p) => v(px + p.x * Math.cos(a) - p.z * Math.sin(a), 0.42 + p.y + p.x * tip, pz + p.x * Math.sin(a) + p.z * Math.cos(a)));
    }
  }

  furnish(m, l, shade);
  return m.build();
}

/** Upright boards with battens over the joints, cut away round the openings, and up into the gables. */
function boardWalls(m: Carpentry, l: Layout, paint: Color, shade: (c: Color, s?: number) => Color): void {
  const wide = 0.19, t = l.wallThick;
  for (const wall of ['front', 'back', 'left', 'right'] as const) {
    const side = wall === 'left' || wall === 'right', half = (side ? l.halfZ : l.halfX) + t / 2, n = Math.round((half * 2) / wide), w = (half * 2) / n;
    for (let i = 0; i < n; i++) {
      const along = -half + (i + 0.5) * w, top = side ? ceilingAt(l, Math.min(l.halfZ, Math.abs(along))) + 0.02 : l.wallTop + 0.03;
      let runs: [number, number][] = [[-l.step - 0.05, top]];
      for (const o of [l.door, ...l.windows]) if (o.wall === wall && Math.abs(along - o.along) < o.width / 2 + w * 0.3) runs = runs.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, o.bottom)], [Math.max(a, o.bottom + o.height), b]]);
      const tone = shade(paint, 0.35), bare = shade(PLANK, 0.3);
      for (const [a, b] of runs) {
        if (b - a < 0.03) continue;
        const y = (a + b) / 2, tall = b - a;
        // Painted outside, bare within.
        m.box(onWall(l, wall, along, y, t * 0.27), side ? v(t * 0.46, tall, w - 0.006) : v(w - 0.006, tall, t * 0.46), tone, WOOD, 'y');
        m.box(onWall(l, wall, along, y, -t * 0.27), side ? v(t * 0.46, tall, w - 0.006) : v(w - 0.006, tall, t * 0.46), bare, WOOD, 'y');
        if (i) m.box(onWall(l, wall, along - w / 2, y, t * 0.55), side ? v(0.02, tall, 0.04) : v(0.04, tall, 0.02), tone, WOOD, 'y');
      }
    }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(v(x * (l.halfX + 0.01), (l.wallTop - l.step) / 2, z * (l.halfZ + 0.01)), v(t + 0.08, l.wallTop + l.step, t + 0.08), shade(DARK), WOOD, 'y');
}

/** A bunk, a table with a stool, shelves, firewood and a few things left behind. */
function furnish(m: Carpentry, l: Layout, shade: (c: Color, s?: number) => Color): void {
  const { bunk, table } = l;
  if (bunk) {
  const bx = (bunk.x0 + bunk.x1) / 2, bz = (bunk.z0 + bunk.z1) / 2, bw = bunk.x1 - bunk.x0, bl = bunk.z1 - bunk.z0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.log(v(bx + sx * (bw / 2 - 0.05), 0, bz + sz * (bl / 2 - 0.05)), v(bx + sx * (bw / 2 - 0.05), 0.62, bz + sz * (bl / 2 - 0.05)), 0.045, shade(LOG), 8);
  m.box(v(bx, 0.36, bz), v(bw - 0.04, 0.1, bl - 0.04), shade(PLANK), WOOD, 'z');
  m.box(v(bx, 0.46, bz), v(bw - 0.12, 0.12, bl - 0.12), FUR.clone().multiplyScalar(1.3), CLOTH);
  m.box(v(bx, 0.54, bz + 0.25), v(bw - 0.04, 0.06, bl * 0.66), WOOL, CLOTH);
  m.box(v(bx, 0.575, bz - 0.08), v(bw - 0.03, 0.03, 0.12), PALE, CLOTH);
  m.box(v(bx, 0.57, bz - bl / 2 + 0.24), v(bw - 0.28, 0.12, 0.3), FUR.clone().multiplyScalar(1.8), CLOTH);
  }

  if (table) {
  const tx = (table.x0 + table.x1) / 2, tz = (table.z0 + table.z1) / 2, tw = table.x1 - table.x0, tl = table.z1 - table.z0;
  for (let i = 0; i < 4; i++) m.box(v(table.x0 + (i + 0.5) * (tw / 4), 0.76, tz), v(tw / 4 - 0.006, 0.045, tl), shade(PLANK), WOOD, 'z');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(v(tx + sx * (tw / 2 - 0.07), 0.37, tz + sz * (tl / 2 - 0.08)), v(0.07, 0.74, 0.07), shade(DARK), WOOD, 'y');
  // A mug, a tin plate and a candle end.
  m.log(v(tx - 0.12, 0.785, tz + 0.3), v(tx - 0.12, 0.88, tz + 0.3), 0.04, new Color(0x3d5a66), 10, METAL);
  m.log(v(tx - 0.05, 0.783, tz - 0.05), v(tx - 0.05, 0.795, tz - 0.05), 0.11, new Color(0x8a8f94), 16, METAL);
  m.log(v(tx + 0.18, 0.783, tz - 0.38), v(tx + 0.18, 0.86, tz - 0.38), 0.022, PALE, 8, CLOTH);
  // The stool, kicked over and rolled into the room at home.
  const stool = l.upset ? (p: Vector3) => v(1.35 + p.y, 0.17 + p.x, 1.35 + p.z + p.y * 0.35) : (p: Vector3) => v(tx - 0.62 + p.x, p.y, tz + 0.12 + p.z);
  m.log(stool(v(0, 0.42, 0)), stool(v(0, 0.46, 0)), 0.17, shade(PLANK), 14);
  for (const a of [0.4, 2.5, 4.6]) m.log(stool(v(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14)), stool(v(Math.cos(a) * 0.09, 0.42, Math.sin(a) * 0.09)), 0.02, shade(DARK), 6);
  }

  // Shelves in the back corner, with tins and jars.
  const sx = l.halfX - 0.29, back = -l.halfZ + 0.6;
  if (l.shelves) for (const y of [1.25, 1.65]) {
    m.box(v(sx, y, back - 0.05), v(0.24, 0.03, 0.8), shade(PLANK), WOOD, 'z');
    for (let i = 0; i < 4; i++) m.log(v(sx, y + 0.015, back - 0.35 + i * 0.19), v(sx, y + 0.1 + (i % 3) * 0.03, back - 0.35 + i * 0.19), 0.045, [new Color(0x7a3327), new Color(0x55604a), new Color(0x8b8f90), new Color(0x8a6b35)][(i + Math.round(y * 10)) % 4], 10, METAL);
  }
  // Pegs by the door with snowshoes: a hoop and lacing each.
  if (l.snowshoes) for (const x of [0.02, 0.42]) {
    const z = l.halfZ - 0.17, hoop = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return v(x + Math.sin(a) * 0.13, 1.35 + Math.cos(a) * 0.3, z); });
    for (let i = 0; i < 16; i++) m.log(hoop[i], hoop[i + 1], 0.011, PALE, 5);
    for (let i = -3; i <= 3; i++) { const w = 0.13 * Math.sqrt(1 - (i / 4) ** 2); m.log(v(x - w, 1.35 + i * 0.075, z), v(x + w, 1.35 + i * 0.075, z), 0.005, FUR, 4); }
  }
  if (l.upset) lifeOfFour(m);
  // Rug in front of the stove, and a stone hearth under it.
  if (!l.stove) return;
  m.box(v(l.stove.x, 0.008, 0.05), v(1.7, 0.016, 1.15), FUR.clone().multiplyScalar(1.5), CLOTH);
  m.box(v(l.stove.x, 0.02, l.stove.z), v(1.15, 0.04, 1.15), new Color(0x57585a), METAL);
}

/** Four lived here until last night: what the other three left behind, and how they went. */
function lifeOfFour(m: Carpentry): void {
  const RED = new Color(0xa23a2c), BLUE = new Color(0x3f6480), PAPER = new Color(0xcfc6ae), TIN = new Color(0x8a8f94);
  const turned = (x: number, y: number, z: number, a: number) => (p: Vector3) => v(x + p.x * Math.cos(a) - p.z * Math.sin(a), y + p.y, z + p.x * Math.sin(a) + p.z * Math.cos(a));
  // Two small mugs still on the table, and one knocked to the floor in a spill.
  m.log(v(3.02, 0.785, 0.5), v(3.02, 0.85, 0.5), 0.03, RED, 10, METAL);
  m.log(v(2.92, 0.785, 0.56), v(2.92, 0.85, 0.56), 0.03, BLUE, 10, METAL);
  m.log(v(2.12, 0.04, 0.72), v(2.17, 0.045, 0.8), 0.04, TIN, 10, METAL);
  m.log(v(2.03, 0.001, 0.62), v(2.03, 0.004, 0.62), 0.17, DARK.clone().multiplyScalar(0.6), 14, METAL);
  // A blanket dragged off the bunk towards the door, in folds.
  const spread = turned(-1.72, 0, -0.35, 0.5);
  for (let i = 0; i < 6; i++) m.box(v(0, 0.02 + (i % 2) * 0.018, i * 0.15 - 0.3), v(0.74 - (i % 3) * 0.08, 0.035, 0.17), WOOL.clone().multiplyScalar(0.85 + (i % 3) * 0.12), CLOTH, 'x', spread);
  // A child's bed on the floor along the wall: a mat, a small blanket and a pillow for two.
  m.box(v(-2.86, 0.05, 0.55), v(0.56, 0.09, 1.1), FUR.clone().multiplyScalar(1.3), CLOTH);
  m.box(v(-2.84, 0.11, 0.68), v(0.58, 0.04, 0.7), BLUE.clone().multiplyScalar(0.8), CLOTH);
  m.box(v(-2.86, 0.13, 0.13), v(0.44, 0.08, 0.2), PALE, CLOTH);
  // One red mitten, dropped on the way out.
  const mitten = turned(-0.72, 0, 1.72, 0.7);
  m.box(v(0, 0.022, 0), v(0.075, 0.035, 0.11), RED, CLOTH, 'x', mitten);
  m.box(v(0, 0.022, 0.075), v(0.06, 0.04, 0.045), PALE, CLOTH, 'x', mitten);
  m.box(v(0.05, 0.02, 0.01), v(0.03, 0.028, 0.06), RED, CLOTH, 'x', mitten);
  // A drawing pinned above the little bed: a house, and four people beside it.
  const wall = -3.3 + 0.15, sheet = (y: number, z: number, h: number, w: number, c: Color, out = 0) => m.box(v(wall + 0.012 + out, 1.18 + y, 1.12 + z), v(0.004, h, w), c, CLOTH);
  sheet(0, 0, 0.22, 0.3, PAPER);
  sheet(-0.02, 0.08, 0.07, 0.08, WOOL, 0.003); sheet(0.03, 0.08, 0.025, 0.1, DARK, 0.004);
  [[0.0, 0.085], [-0.045, 0.075], [-0.085, 0.05], [-0.12, 0.04]].forEach(([z, h], i) => { sheet(-0.06 + h / 2, z, h, 0.014, i > 1 ? RED : DARK, 0.003); sheet(-0.06 + h + 0.008, z, 0.018, 0.018, DARK, 0.004); });
  sheet(-0.068, 0, 0.006, 0.27, BLUE, 0.003);
}

/** The iron stove, open at the mouth, with its pipe going up through the roof. */
function buildStove(l: Layout, at: { x: number; z: number }): BufferGeometry {
  const m = new Carpentry(), { x, z } = at, w = 0.6, d = 0.66, y0 = 0.26, y1 = 0.86, t = 0.035;
  const box = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, c = IRON) => m.box(v(x + cx, cy, z + cz), v(sx, sy, sz), c, METAL);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(sx * 0.24, 0.15, sz * 0.26, 0.05, 0.24, 0.05);
  const mid = (y0 + y1) / 2, tall = y1 - y0;
  box(0, y0, 0, w, t, d);
  box(0, y1, 0.01, w + 0.06, t * 1.3, d + 0.08);
  for (const s of [-1, 1]) box(s * (w / 2 - t / 2), mid, 0, t, tall, d);
  box(0, mid, -d / 2 + t / 2, w, tall, t);
  // The front, leaving a wide mouth.
  const f = d / 2 - t / 2;
  box(0, y1 - 0.06, f, w, 0.12, t);
  box(0, y0 + 0.05, f, w, 0.1, t);
  for (const s of [-1, 1]) box(s * (w / 2 - 0.045), mid, f, 0.09, tall, t);
  // Its door stands open to one side, and a plate sticks out to catch ash.
  m.box(v(x - 0.38, mid + 0.02, z + d / 2 + 0.11), v(0.03, 0.4, 0.25), IRON.clone().multiplyScalar(1.3), METAL);
  box(0, y0 - 0.01, d / 2 + 0.07, 0.5, 0.025, 0.16);
  // A kettle keeping warm.
  m.log(v(x + 0.13, y1 + 0.02, z + 0.12), v(x + 0.13, y1 + 0.17, z + 0.12), 0.09, new Color(0x3b4a50), 14, METAL);
  m.log(v(x + 0.2, y1 + 0.08, z + 0.15), v(x + 0.29, y1 + 0.16, z + 0.19), 0.015, new Color(0x3b4a50), 6, METAL);
  const pipe = l.wallTop + l.rise + 0.55, pz = z - 0.12;
  m.log(v(x, y1, pz), v(x, pipe, pz), 0.075, IRON.clone().multiplyScalar(1.4), 14, METAL);
  for (const y of [1.35, 1.95]) m.log(v(x, y, pz), v(x, y + 0.04, pz), 0.084, IRON, 14, METAL);
  const roof = ceilingAt(l, pz);
  m.log(v(x, roof - 0.02, pz), v(x, roof + 0.42, pz), 0.12, IRON, 14, METAL);
  m.log(v(x, pipe + 0.07, pz), v(x, pipe + 0.1, pz), 0.14, IRON, 14, METAL);
  for (const a of [0, 2.1, 4.2]) m.log(v(x + Math.cos(a) * 0.07, pipe, pz + Math.sin(a) * 0.07), v(x + Math.cos(a) * 0.07, pipe + 0.08, pz + Math.sin(a) * 0.07), 0.008, IRON, 4, METAL);
  return m.build();
}

/** Hung on its left edge, which is the model's origin. */
function buildDoor(l: Layout): BufferGeometry {
  const m = new Carpentry(), w = l.door.width - 0.16, h = l.door.height - 0.05, n = 5;
  for (let i = 0; i < n; i++) m.box(v((i + 0.5) * (w / n), h / 2 + 0.01, 0), v(w / n - 0.007, h, 0.05), PLANK.clone().multiplyScalar(0.72 + ((i * 7) % 5) * 0.08), WOOD, 'y');
  for (const s of [-1, 1]) {
    for (const y of [0.35, 1.62]) m.box(v(w / 2, y, s * 0.038), v(w - 0.08, 0.13, 0.028), DARK, WOOD, 'x');
    m.log(v(w - 0.1, 0.98, s * 0.09), v(w - 0.1, 1.14, s * 0.09), 0.014, IRON, 6, METAL);
    for (const y of [0.98, 1.14]) m.log(v(w - 0.1, y, 0), v(w - 0.1, y, s * 0.09), 0.01, IRON, 6, METAL);
  }
  return m.build();
}

/** Weathered timber, iron, cloth and snow in one material. It opens up where it would hide the player outside. */
function createMaterial(): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 frond; varying vec3 vGrain; varying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = frond; vWPos = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPlayerView; uniform vec2 uWindow; uniform float uTime, uLensInside; varying vec3 vGrain; varying vec3 vWPos; ${NOISE_GLSL} ${PAINT_WORLD_GLSL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uLensInside < 0.5) {
          vec3 f = -vViewPosition;
          float ahead = f.z - uPlayerView.z;
          if (ahead > 0.25) {
            vec2 off = (f.xy / -f.z - uPlayerView.xy / -uPlayerView.z) * -uPlayerView.z;
            float hide = (1.0 - smoothstep(uWindow.x, uWindow.y, length(off * vec2(1.0, 0.72)))) * smoothstep(0.25, 0.6, ahead);
            hide = max(hide, 1.0 - smoothstep(0.34, 0.46, f.z / uPlayerView.z));
            if (hide > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
          }
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 g = vGrain.xz;
          if (vGrain.y < 0.5) {
            float streak = tNoise(vec2(g.x * 2.2, g.y * 75.0)) * 0.6 + tNoise(vec2(g.x * 7.0, g.y * 190.0)) * 0.4;
            float check = smoothstep(0.80, 0.93, tNoise(vec2(g.x * 1.3 + 40.0, g.y * 46.0)));
            float knot = smoothstep(0.16, 0.03, length(vec2(fract(g.x * 0.9) - 0.5, (fract(g.y * 6.0) - 0.5) * 0.22))) * step(0.72, tRandom(floor(vec2(g.x * 0.9, g.y * 6.0))));
            diffuseColor.rgb *= (0.62 + 0.6 * streak) * (1.0 - 0.6 * check) * (1.0 - 0.5 * knot) * (0.82 + 0.36 * tFbm(g * vec2(0.8, 3.0)));
          } else if (vGrain.y < 1.5) diffuseColor.rgb *= 0.95 + 0.07 * tFbm(vWPos.xz * 3.0);
          else if (vGrain.y < 2.5) diffuseColor.rgb *= 0.6 + 0.7 * tFbm(vWPos.xy * 14.0 + vWPos.z * 11.0);
          else diffuseColor.rgb *= 0.55 + 0.45 * tNoise(vWPos.xz * 90.0) + 0.35 * tFbm(vWPos.xz * 9.0);
          if (vGrain.y < 0.5) paintStrokes(vec3(g.x, g.y, 0.0), vec3(1.0, 0.0, 0.0), 0.07); else paintStrokes(vWPos, vec3(0.5, 0.2, 0.3), 0.12);
          diffuseColor.rgb = paintColour(diffuseColor.rgb);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vGrain.y > 1.5 && vGrain.y < 2.5) roughnessFactor = 0.5;')
      .replace('#include <lights_fragment_end>', CLOUD_LIGHT_GLSL)
      .replace('#include <opaque_fragment>', PAINT_FINISH);
  };
  return mat;
}

/** Panes frosted from the edges inwards. */
function createGlass(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { ...shared, uAir: { value: new Color() }, uGlow: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uAir; uniform float uGlow; varying vec2 vUv; varying vec3 vAt; ${NOISE_GLSL}
      void main() {
        vec2 pane = abs(fract(vUv * 2.0) - 0.5) * 2.0;
        float edge = max(pane.x, pane.y), n = tFbm(vec2(vAt.x + vAt.z, vAt.y) * 14.0);
        float frost = smoothstep(0.35, 1.05, edge + (n - 0.5) * 0.7);
        // Firelight catches in the frost.
        gl_FragColor = vec4(uAir * (0.75 + 0.5 * n) + vec3(1.0, 0.42, 0.12) * uGlow * (0.35 + 0.5 * n), 0.05 + 0.25 * uGlow + (0.62 - 0.1 * uGlow) * frost);
      }`,
  });
}

export interface CabinModel { object: Group; door: Mesh; /** One for each window. */ panes: Mesh[]; /** Boards that can be nailed over each way in, the door first. */ boards: Mesh[][]; /** Of the chest, if there is one. */ lid: Mesh | null; glass: ShaderMaterial; stoveLogs: Mesh[] }
interface Parts { shell: BufferGeometry; stove: BufferGeometry | null; door: BufferGeometry }
const parts = new Map<Layout, Parts>();
let common: { wood: BufferGeometry; board: BufferGeometry; chest: BufferGeometry; lid: BufferGeometry; timber: MeshStandardMaterial; glass: ShaderMaterial } | null = null;

/** A plank chest with iron straps. Its lid is separate and hinged along the back. */
function buildChest(): { chest: BufferGeometry; lid: BufferGeometry } {
  const m = new Carpentry(), lid = new Carpentry(), w = 0.86, d = 0.46, h = 0.4;
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.box(v(0, 0.03 + (i + 0.5) * (h / 3), s * (d / 2 - 0.015)), v(w, h / 3 - 0.005, 0.03), PLANK.clone().multiplyScalar(0.7 + i * 0.07), WOOD, 'x');
  for (const s of [-1, 1]) m.box(v(s * (w / 2 - 0.015), 0.03 + h / 2, 0), v(0.03, h, d - 0.06), PLANK.clone().multiplyScalar(0.75), WOOD, 'z');
  m.box(v(0, 0.04, 0), v(w - 0.04, 0.03, d - 0.04), DARK);
  for (const s of [-0.3, 0.3]) { m.box(v(s, 0.03 + h / 2, d / 2 + 0.004), v(0.045, h, 0.008), IRON, METAL); lid.box(v(s, 0.022, d / 2 + 0.002), v(0.045, 0.054, d + 0.012), IRON, METAL); }
  for (let i = 0; i < 3; i++) lid.box(v(0, 0.022, (i + 0.5) * (d / 3)), v(w + 0.03, 0.045, d / 3 - 0.004), PLANK.clone().multiplyScalar(0.8 + ((i * 2) % 3) * 0.06), WOOD, 'x');
  lid.box(v(0, 0, d + 0.008), v(0.07, 0.09, 0.014), IRON, METAL);
  return { chest: m.build(), lid: lid.build() };
}

/** One building. The heavy parts are made once for each layout and shared. */
export function createCabin(l: Layout): CabinModel {
  if (!common) {
    const wood = new Carpentry(), board = new Carpentry();
    wood.log(v(-0.2, 0, 0), v(0.2, 0, 0), 0.055, LOG, 9);
    board.box(v(0, 0, 0), v(1, 0.15, 0.028), PLANK, WOOD, 'x');
    common = { wood: wood.build(), board: board.build(), ...buildChest(), timber: createMaterial(), glass: createGlass() };
  }
  const { timber, glass } = common, shared_ = common;
  let own = parts.get(l);
  if (!own) parts.set(l, (own = { shell: buildShell(l), stove: l.stove && buildStove(l, l.stove), door: buildDoor(l) }));
  const object = new Group(), solid = (g: BufferGeometry) => { const mesh = new Mesh(g, timber); mesh.castShadow = mesh.receiveShadow = true; return mesh; };
  object.add(solid(own.shell));
  if (own.stove) object.add(solid(own.stove));
  const door = solid(own.door);
  door.position.set(l.door.along - l.door.width / 2 + 0.08, 0, l.halfZ);
  door.visible = !l.doorless;
  object.add(door);
  let lid: Mesh | null = null;
  const keep = l.places.chest;
  if (keep) {
    const chest = solid(shared_.chest);
    chest.position.set(keep.x, keep.y, keep.z);
    chest.rotation.y = keep.turn?.[1] ?? 0;
    lid = solid(shared_.lid);
    lid.position.set(0, 0.43, -0.23);
    chest.add(lid);
    object.add(chest);
  }
  const panes: Mesh[] = [];
  for (const o of l.windows) {
    const pane = new Mesh(new PlaneGeometry(o.width - 0.1, o.height), glass);
    pane.position.copy(onWall(l, o.wall, o.along, o.bottom + o.height / 2));
    if (o.wall === 'left' || o.wall === 'right') pane.rotation.y = Math.PI / 2;
    pane.renderOrder = 18;
    object.add(pane);
    panes.push(pane);
  }
  // Nailed on the inside, each a little crooked.
  const boards = [l.door, ...l.windows].map((o, i) => [0, 1, 2].map((k) => {
    const mesh = solid(shared_.board), side = o.wall === 'left' || o.wall === 'right', inward = o.wall === 'front' || o.wall === 'right' ? -1 : 1;
    mesh.position.copy(onWall(l, o.wall, o.along, o.bottom + o.height * [0.5, 0.22, 0.78][k]));
    mesh.position[side ? 'x' : 'z'] += inward * (l.wallThick / 2 + 0.02);
    mesh.rotation.set(0, side ? Math.PI / 2 : 0, ((i * 5 + k * 7) % 5 - 2) * 0.045, 'YXZ');
    mesh.scale.x = o.width + 0.24;
    mesh.visible = false;
    object.add(mesh);
    return mesh;
  }));
  const hearth = l.stove, stoveLogs = !hearth ? [] : [[-0.02, 0.35, 0.02, 0.12], [0.02, 0.36, -0.12, -0.1], [0, 0.45, -0.04, 0.3]].map(([x, y, z, turn]) => {
    const mesh = solid(shared_.wood);
    mesh.position.set(hearth.x + x, y, hearth.z + z);
    mesh.rotation.y = turn;
    mesh.visible = false;
    object.add(mesh);
    return mesh;
  });
  return { object, door, panes, boards, lid, glass, stoveLogs };
}

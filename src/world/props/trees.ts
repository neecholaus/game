import { Color, Vector3, type BufferGeometry } from 'three';
import { createRng, type Rng } from '../../core/random';
import { MeshBuilder } from './MeshBuilder';

/** Luck of its own for one part of a tree, so that leaving something out of a lighter copy moves nothing else. */
const fork = (rng: Rng): Rng => createRng(Math.floor(rng() * 4294967296));

const SNOW = new Color(0xdfe8f2);
const NEEDLES = [new Color(0x2f5040), new Color(0x3b5d42), new Color(0x4a6545)];
const BARK = new Color(0x3d3029);
const DEAD = new Color(0x5a4f48);
const BIRCH = new Color(0xcfcac0);
const BIRCH_TWIG = new Color(0x4b3a35);

/**
 * Whorls of drooping boughs around a trunk. Close to, each is a curved spray that lifts at its tip with smaller ones
 * branching from it; `light` keeps every bough but in two pieces, and `far` has every other one of them, half as wide again.
 */
export function buildSpruce(rng: Rng, far: boolean, height: number, spread: number, trunk: number, light = far): BufferGeometry {
  const m = new MeshBuilder();
  m.tube(new Vector3(0, -0.3, 0), new Vector3(0, height * 0.94, 0), trunk, 0.015, light ? 3 : 6, BARK);

  const whorls = Math.round(7 + height * 1.35);
  const start = height * (0.07 + rng() * 0.06);
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const y = start + (height * 0.97 - start) * t ** 0.92;
    // Never quite even: a long whorl here, a thin one there, and the lowest worn short.
    const reach = spread * ((1 - t) ** 0.8 * 0.98 + 0.06) * (0.78 + rng() * 0.4) * (w === 0 ? 0.75 : 1);
    const boughs = Math.round(9 - t * 4.4);
    const twist = rng() * Math.PI * 2;
    for (let b = 0; b < boughs; b++) {
      const angle = twist + ((b + (rng() - 0.5) * 0.5) / boughs) * Math.PI * 2;
      const long = reach * (0.78 + rng() * 0.4), own = fork(rng);
      if (!far || b % 2 === w % 2) addBough(m, own, y, angle, long, (far ? 1.65 : light ? 1.12 : 1) * (2.5 / boughs), t, light);
    }
  }
  const tip = new Vector3(0, height * 1.03, 0);
  m.tube(new Vector3(0, height * 0.9, 0), tip, 0.05, 0, 3, NEEDLES[1], SNOW);
  return m.build();
}

function addBough(m: MeshBuilder, rng: Rng, y: number, angle: number, length: number, spreadFactor: number, t: number, far: boolean): void {
  const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
  const side = new Vector3(-out.z, 0, out.x);
  const droop = length * (0.52 - t * 0.2 + rng() * 0.14);
  const half = length * spreadFactor * 0.95;
  const at = (along: number, drop: number, across: number) =>
    new Vector3(0, y - drop, 0).addScaledVector(out, along).addScaledVector(side, across);

  const root = at(0, -length * 0.1, 0);
  // Shaded near the trunk and beneath, and no two boughs of one green.
  const spine = at(length * 0.6, droop * 0.36, 0);
  const left = at(length * 0.62, droop * 0.86, -half);
  const right = at(length * 0.62, droop * 0.86, half);
  const tip = at(length, droop, 0);

  const green = NEEDLES[Math.floor(rng() * 3)].clone().lerp(NEEDLES[Math.floor(rng() * 3)], rng()).multiplyScalar(0.84 + rng() * 0.3);
  const dark = green.clone().multiplyScalar(0.36);
  const fresh = green.clone().multiplyScalar(1.32);
  const load = 0.25 + rng() * 0.75;

  // Normals lean outwards so the whole tree shades as one soft volume.
  const nUp = new Vector3(0, 0.85, 0).addScaledVector(out, 0.5).normalize();
  const nL = new Vector3(0, 0.55, 0).addScaledVector(out, 0.6).addScaledVector(side, -0.55).normalize();
  const nR = new Vector3(0, 0.55, 0).addScaledVector(out, 0.6).addScaledVector(side, 0.55).normalize();
  tip.y += length * 0.1;
  const s = 0.62;
  const fRoot = [0, 0, load], fLeft = [-1, s, load], fRight = [1, s, load], fTip = [0, 1, load];
  if (far) {
    m.tri([root, tip, left], [dark, fresh, green], [nUp, nUp, nL], [...fRoot, ...fTip, ...fLeft]);
    m.tri([root, right, tip], [dark, green, fresh], [nUp, nR, nUp], [...fRoot, ...fRight, ...fTip]);
    return;
  }
  // A spray from `a` by way of its widest place to a tip that lifts a little.
  const spray = (a: Vector3, mid: Vector3, l: Vector3, r: Vector3, end: Vector3, inner: Color, load_: number) => {
    const f = (x: number, y: number) => [x, y, load_];
    m.tri([a, mid, l], [inner, green, green], [nUp, nUp, nL], [...f(0, 0), ...f(0, s), ...f(-1, s)]);
    m.tri([a, r, mid], [inner, green, green], [nUp, nR, nUp], [...f(0, 0), ...f(1, s), ...f(0, s)]);
    m.tri([l, mid, end], [green, green, fresh], [nL, nUp, nUp], [...f(-1, s), ...f(0, s), ...f(0, 1)]);
    m.tri([mid, r, end], [green, green, fresh], [nUp, nR, nUp], [...f(0, s), ...f(1, s), ...f(0, 1)]);
  };
  spray(root, spine, left, right, tip, dark, load);
  if (t > 0.7) return;
  // Two smaller ones off it, one to each side, hanging a little below.
  for (const way of [-1, 1]) {
    const from = 0.16 + rng() * 0.16, long = length * (0.5 + rng() * 0.16), a = way * (0.62 + rng() * 0.25), dir = out.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)), over = new Vector3(-dir.z, 0, dir.x);
    const start = at(length * from, droop * from * 0.55, 0), sag = long * (0.36 + rng() * 0.2), wide = half * 0.62, p = (along: number, drop: number, x: number) => start.clone().addScaledVector(dir, long * along).addScaledVector(over, x).setY(start.y - drop);
    const l = p(0.62, sag * 0.95, -wide), r = p(0.62, sag * 0.95, wide), end = p(1, sag * 0.8, 0), less = load * (0.5 + rng() * 0.5);
    m.tri([start, end, l], [dark, fresh, green], [nUp, nUp, nL], [0, 0, less, 0, 1, less, -1, s, less]);
    m.tri([start, r, end], [dark, green, fresh], [nUp, nR, nUp], [0, 0, less, 1, s, less, 0, 1, less]);
  }
}

/** `twigs`: one in this many is drawn, stouter to make up for it, and the rest more plainly. */
interface Growth { trunk: Color; twig: Color; levels: number; children: number[]; twigs?: number }

/** Grow a branch and, recursively, its children. Level 0 is the finest twig. */
function grow(m: MeshBuilder, rng: Rng, from: Vector3, dir: Vector3, length: number, radius: number, level: number, g: Growth): void {
  const color = g.twig.clone().lerp(g.trunk, level / g.levels);
  const bend = new Vector3(rng() - 0.5, 0.2, rng() - 0.5).multiplyScalar(0.35);
  const bent = dir.clone().add(bend).normalize();
  const plain = g.twigs ?? 1;
  if (level === 0) {
    if (plain === 1 || rng() * plain < 1) m.tube(from, from.clone().addScaledVector(bent, length), radius * Math.sqrt(plain), radius * 0.3, 3, color);
    return;
  }
  const mid = from.clone().addScaledVector(dir, length * 0.5);
  const end = mid.clone().addScaledVector(bent, length * 0.5);
  const sides = level === g.levels ? 7 : 4;
  if (plain > 1 && level < g.levels) m.tube(from, end, radius, radius * 0.3, 3, color, SNOW);
  else { m.tube(from, mid, radius, radius * 0.75, plain > 1 ? 4 : sides, color, SNOW); m.tube(mid, end, radius * 0.75, radius * 0.3, plain > 1 ? 4 : sides, color, SNOW); }
  const count = g.children[g.levels - level];
  for (let i = 0; i < count; i++) {
    const t = 0.3 + (0.7 * (i + rng() * 0.7)) / count;
    const base = t < 0.5 ? from.clone().lerp(mid, t * 2) : mid.clone().lerp(end, t * 2 - 1);
    const a = i * 2.4 + rng();
    const d = new Vector3(Math.cos(a) * 0.7, 0.72, Math.sin(a) * 0.7).lerp(bent, 0.3).normalize();
    grow(m, fork(rng), base, d, length * (0.52 - t * 0.24), radius * 0.42, level - 1, g);
  }
}

/** Slim white trunk, often leaning, with a haze of fine dark twigs. */
export function buildBirch(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  const lean = new Vector3((rng() - 0.5) * 0.3, 1, (rng() - 0.5) * 0.3).normalize();
  const children = [10, 5, 4];
  grow(m, rng, new Vector3(0, -0.2, 0), lean, 6.8, 0.12, children.length, { trunk: BIRCH, twig: BIRCH_TWIG, levels: children.length, children, twigs: far ? 5 : 1 });
  return m.build();
}

/** A dead standing trunk with broken limbs. */
export function buildSnag(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  const h = 4 + rng() * 3;
  const top = new Vector3((rng() - 0.5) * 0.7, h, (rng() - 0.5) * 0.7);
  m.tube(new Vector3(0, -0.3, 0), top, 0.2, 0.06, far ? 4 : 7, DEAD, SNOW);
  const limbs = 11;
  for (let i = 0; i < limbs; i++) {
    const base = new Vector3().lerp(top, 0.3 + 0.65 * (i / limbs));
    const a = i * 2.4 + rng();
    const l = 0.3 + rng() * 0.8;
    if (far && i % 2) continue;
    m.tube(base, base.clone().add(new Vector3(Math.cos(a) * l, -0.1 * l, Math.sin(a) * l)), 0.035, 0.01, 3, DEAD, SNOW);
  }
  return m.build();
}

export function buildLog(rng: Rng, tint: number): BufferGeometry {
  const m = new MeshBuilder();
  const color = new Color(tint);
  const a = new Vector3(-1.5, 0.16, 0);
  const b = new Vector3(1.6, 0.2, (rng() - 0.5) * 0.4);
  m.tube(a, b, 0.24, 0.15, 9, color, SNOW);
  m.tube(new Vector3(-1.52, 0.16, 0), a, 0, 0.24, 9, color.clone().multiplyScalar(1.5));
  m.tube(b, b.clone().setX(1.62), 0.15, 0, 9, color.clone().multiplyScalar(1.5));
  for (let i = 0; i < 4; i++) {
    const base = a.clone().lerp(b, 0.3 + i * 0.18);
    m.tube(base, base.clone().add(new Vector3(0.2, 0.25 + rng() * 0.4, (rng() - 0.5) * 1.1)), 0.04, 0.012, 3, color, SNOW);
  }
  return m.build();
}

const LARCH_BARK = new Color(0x57463a), LARCH_TWIG = new Color(0x6a5644), ALDER_BARK = new Color(0x55504b), ALDER_TWIG = new Color(0x4a3430);

/** A tall bare larch: a straight trunk with short, sparse limbs, thinning to a point. There is plenty to see past at eye level. */
export function buildLarch(rng: Rng, far: boolean, light = far): BufferGeometry {
  const m = new MeshBuilder(), h = 10, sway = () => (rng() - 0.5) * 0.35, mid = new Vector3(sway(), h * 0.55, sway()), top = new Vector3(mid.x + sway(), h, mid.z + sway());
  m.tube(new Vector3(0, -0.3, 0), mid, 0.2, 0.12, light ? 4 : 7, LARCH_BARK);
  m.tube(mid, top, 0.12, 0.015, light ? 3 : 5, LARCH_BARK);
  const limbs = 40;
  for (let i = 0; i < limbs; i++) {
    const own = fork(rng);
    if (far ? i % 5 > 1 : light && i % 4 === 3) continue;
    const t = 0.24 + 0.74 * (i / limbs), y = h * t, base = y < mid.y ? new Vector3(0, 0, 0).lerp(mid, y / mid.y) : mid.clone().lerp(top, (y - mid.y) / (h - mid.y));
    const a = i * 2.4 + own(), long = (0.35 + 1.5 * (1 - t)) * (0.55 + own() * 0.6), out = new Vector3(Math.cos(a), 0, Math.sin(a));
    const elbow = base.clone().addScaledVector(out, long * 0.6).setY(y - long * 0.12), end = base.clone().addScaledVector(out, long).setY(y + long * 0.1);
    if (light) { m.tube(base, end, 0.035 * (1.3 - t), 0.008, 3, LARCH_TWIG); continue; }
    m.tube(base, elbow, 0.035 * (1.3 - t), 0.02, 3, LARCH_TWIG, SNOW);
    m.tube(elbow, end, 0.02, 0.006, 3, LARCH_TWIG);
    for (const k of [0.45, 0.8]) m.tube(base.clone().lerp(end, k), base.clone().lerp(end, k).add(new Vector3((own() - 0.5) * long * 0.5, 0.1 + own() * 0.16, (own() - 0.5) * long * 0.5)), 0.01, 0.004, 3, LARCH_TWIG);
  }
  return m.build();
}

/** A low bare alder: several crooked stems from one foot, a tangle at the height of his eyes. */
export function buildAlder(rng: Rng, far: boolean, light = far): BufferGeometry {
  const m = new MeshBuilder(), stems = 4, children = [5, 3];
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * 6.283 + rng(), lean = 0.3 + rng() * 0.4;
    grow(m, rng, new Vector3(Math.cos(a) * 0.1, -0.2, Math.sin(a) * 0.1), new Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize(), 3.3 + rng() * 1.1, 0.075, children.length, { trunk: ALDER_BARK, twig: ALDER_TWIG, levels: children.length, children, twigs: far ? 4 : light ? 1.6 : 1 });
  }
  return m.build();
}

interface Leafy {
  height: number; trunk: number; bark: number;
  /** Underside of the crown, and how far it reaches out. */
  low: number; wide: number;
  /** Sprays of leaves in the full model, and how big each is. */
  sprays: number; size: number;
  hues: number[];
  stems?: number;
}

/** What a broadleaf in autumn is made of: some stand clear at eye level, some reach the ground. */
export const LEAFY = {
  aspen: { height: 9.5, trunk: 0.15, bark: 0xb9b5a2, low: 3.9, wide: 1.55, sprays: 150, size: 1, hues: [0xd9a521, 0xe0b73a, 0xc78f1e] },
  maple: { height: 7, trunk: 0.18, bark: 0x4a3f38, low: 1.7, wide: 2.5, sprays: 190, size: 1.15, hues: [0xa8321c, 0xb8431f, 0x8c2618] },
  rowan: { height: 5, trunk: 0.1, bark: 0x5a4d42, low: 2.1, wide: 1.6, sprays: 105, size: 0.95, hues: [0xc7641d, 0xd47a26, 0xb5501c] },
  willow: { height: 3.1, trunk: 0.07, bark: 0x5b5138, low: 0.15, wide: 1.45, sprays: 100, size: 0.85, hues: [0x7d8436, 0x98933a, 0x667637], stems: 5 },
} satisfies Record<string, Leafy>;

/** `tier` 0 has every spray, 1 about half of them, 2 a few large ones. Each spray is one card that the shader cuts into leaves. */
export function buildLeafy(rng: Rng, tier: 0 | 1 | 2, o: Leafy): BufferGeometry {
  const m = new MeshBuilder(), bark = new Color(o.bark), stems = o.stems ?? 1, middle = (o.low + o.height) / 2, half = (o.height - o.low) / 2;
  const limbs = [7, 7, 0][tier], limb = fork(rng), crown = fork(rng);
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * 6.283 + rng(), out = stems > 1 ? o.wide * 0.6 : 0.15, top = new Vector3(Math.cos(a) * out, o.height * 0.86, Math.sin(a) * out);
    m.tube(new Vector3(0, -0.3, 0), top, o.trunk, o.trunk * 0.15, tier ? 4 : 7, bark);
    if (stems === 1) for (let k = 0; k < limbs; k++) {
      const b = k * 2.4 + limb(), from = o.low * 0.85 + (o.height * 0.7 - o.low * 0.85) * (k / limbs);
      m.tube(new Vector3().lerp(top, from / top.y), new Vector3(Math.cos(b) * o.wide * 0.7, from + half * 0.6, Math.sin(b) * o.wide * 0.7), o.trunk * 0.38, 0.012, 3, bark);
    }
  }
  const count = Math.round(o.sprays * [0.85, 0.4, 0.2][tier]), size = o.size * [1.05, 1.45, 2][tier], n = new Vector3(), u = new Vector3(), v = new Vector3();
  // Several clumps with gaps between, narrower towards the top, so that no crown is an egg.
  const clumps = Array.from({ length: 8 }, (_, i) => {
    const t = (i + 0.5) / 8, a = i * 2.4 + crown(), reach = o.wide * (1.05 - 0.75 * t) * (0.45 + crown() * 0.3);
    return { at: new Vector3(Math.cos(a) * reach, o.low + (o.height - o.low) * (0.12 + 0.76 * t), Math.sin(a) * reach), r: o.wide * (0.62 - 0.24 * t) * (0.8 + crown() * 0.4), tall: Math.max(0.75, half / o.wide / 1.9) };
  });
  // The lighter copies have the first of the same sprays, grown larger.
  for (let i = 0; i < count; i++) {
    const luck = fork(crown);
    const k = clumps[i % 8], y = 1 - 2 * luck(), a = luck() * 6.283, ring = Math.sqrt(1 - y * y), r = luck() < 0.12 ? 0.5 : 0.85 + luck() * 0.25;
    const c = new Vector3(k.at.x + Math.cos(a) * ring * k.r * r, Math.max(o.low, k.at.y + y * k.r * k.tall * r), k.at.z + Math.sin(a) * ring * k.r * r);
    // Lit as part of its clump and of the whole crown.
    n.set(Math.cos(a) * ring + (c.x / o.wide) * 0.8, y + ((c.y - middle) / half) * 0.6, Math.sin(a) * ring + (c.z / o.wide) * 0.8).normalize();
    // Facing outwards on the whole, but no two alike.
    const face = n.clone().add(new Vector3(luck() - 0.5, luck() - 0.3, luck() - 0.5).multiplyScalar(1.3)).normalize();
    u.set(luck() - 0.5, luck() - 0.5, luck() - 0.5).cross(face).normalize().multiplyScalar(size / 2); v.crossVectors(face, u);
    // Dark inside and beneath, bright where the sky reaches.
    const tone = new Color(o.hues[Math.floor(luck() * o.hues.length)]).multiplyScalar((0.55 + 0.45 * r) * (0.8 + 0.2 * n.y) * (0.88 + luck() * 0.24)), shade = n.clone().setY(n.y * 0.7 + 0.35).normalize(), load = luck() * 0.98 + tier;
    const at = (x: number, z: number) => c.clone().addScaledVector(u, x).addScaledVector(v, z), leaf = (x: number, z: number) => [x, -3 + z, load];
    const A = at(-1, -1), B = at(1, -1), C = at(1, 1), D = at(-1, 1);
    m.tri([A, B, C], [tone, tone, tone], [shade, shade, shade], [...leaf(-1, -1), ...leaf(1, -1), ...leaf(1, 1)]);
    m.tri([A, C, D], [tone, tone, tone], [shade, shade, shade], [...leaf(-1, -1), ...leaf(1, 1), ...leaf(-1, 1)]);
  }
  return m.build();
}

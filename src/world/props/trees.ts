import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { MeshBuilder } from './MeshBuilder';

const SNOW = new Color(0xdfe8f2);
const NEEDLES = [new Color(0x2f5040), new Color(0x3b5d42), new Color(0x4a6545)];
const BARK = new Color(0x3d3029);
const DEAD = new Color(0x5a4f48);
const BIRCH = new Color(0xcfcac0);
const BIRCH_TWIG = new Color(0x4b3a35);

/** `far` has fewer boughs. `light` has every one of them, each in two pieces rather than four. */
/** Whorls of drooping boughs around a trunk, each bough a folded blade with snow along its spine. */
export function buildSpruce(rng: Rng, far: boolean, height: number, spread: number, trunk: number, light = far): BufferGeometry {
  const m = new MeshBuilder();
  m.tube(new Vector3(0, -0.3, 0), new Vector3(0, height * 0.94, 0), trunk, 0.015, light ? 3 : 6, BARK);

  const whorls = Math.round((far ? 0.55 : 1) * (7 + height * 1.35));
  const start = height * (0.07 + rng() * 0.06);
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const y = start + (height * 0.97 - start) * t ** 0.92;
    const reach = spread * ((1 - t) ** 0.8 * 0.95 + 0.06) * (0.86 + rng() * 0.28);
    const boughs = far ? 5 : Math.round(9 - t * 4);
    const twist = rng() * Math.PI * 2;
    for (let b = 0; b < boughs; b++) {
      const angle = twist + ((b + (rng() - 0.5) * 0.5) / boughs) * Math.PI * 2;
      addBough(m, rng, y, angle, reach * (0.78 + rng() * 0.4), (far ? 1.2 : 1) * (2.5 / boughs), t, light);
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
  const spine = at(length * 0.6, droop * 0.36, 0);
  const left = at(length * 0.62, droop * 0.86, -half);
  const right = at(length * 0.62, droop * 0.86, half);
  const tip = at(length, droop, 0);

  const green = NEEDLES[Math.floor(rng() * 3)].clone().multiplyScalar(0.85 + rng() * 0.3);
  const dark = green.clone().multiplyScalar(0.5);
  const fresh = green.clone().multiplyScalar(1.25);
  const load = 0.25 + rng() * 0.75;

  // Normals lean outwards so the whole tree shades as one soft volume.
  const nUp = new Vector3(0, 0.85, 0).addScaledVector(out, 0.5).normalize();
  const nL = new Vector3(0, 0.55, 0).addScaledVector(out, 0.6).addScaledVector(side, -0.55).normalize();
  const nR = new Vector3(0, 0.55, 0).addScaledVector(out, 0.6).addScaledVector(side, 0.55).normalize();
  const s = 0.62;
  const fRoot = [0, 0, load], fSpine = [0, s, load], fLeft = [-1, s, load], fRight = [1, s, load], fTip = [0, 1, load];
  if (far) {
    m.tri([root, tip, left], [dark, fresh, green], [nUp, nUp, nL], [...fRoot, ...fTip, ...fLeft]);
    m.tri([root, right, tip], [dark, green, fresh], [nUp, nR, nUp], [...fRoot, ...fRight, ...fTip]);
    return;
  }
  m.tri([root, spine, left], [dark, green, green], [nUp, nUp, nL], [...fRoot, ...fSpine, ...fLeft]);
  m.tri([root, right, spine], [dark, green, green], [nUp, nR, nUp], [...fRoot, ...fRight, ...fSpine]);
  m.tri([left, spine, tip], [green, green, fresh], [nL, nUp, nUp], [...fLeft, ...fSpine, ...fTip]);
  m.tri([spine, right, tip], [green, green, fresh], [nUp, nR, nUp], [...fSpine, ...fRight, ...fTip]);
}

interface Growth { trunk: Color; twig: Color; levels: number; children: number[] }

/** Grow a branch and, recursively, its children. Level 0 is the finest twig. */
function grow(m: MeshBuilder, rng: Rng, from: Vector3, dir: Vector3, length: number, radius: number, level: number, g: Growth): void {
  const color = g.twig.clone().lerp(g.trunk, level / g.levels);
  const bend = new Vector3(rng() - 0.5, 0.2, rng() - 0.5).multiplyScalar(0.35);
  const bent = dir.clone().add(bend).normalize();
  if (level === 0) {
    m.tube(from, from.clone().addScaledVector(bent, length), radius, radius * 0.3, 3, color);
    return;
  }
  const mid = from.clone().addScaledVector(dir, length * 0.5);
  const end = mid.clone().addScaledVector(bent, length * 0.5);
  const sides = level === g.levels ? 7 : 4;
  m.tube(from, mid, radius, radius * 0.75, sides, color, SNOW);
  m.tube(mid, end, radius * 0.75, radius * 0.3, sides, color, SNOW);
  const count = g.children[g.levels - level];
  for (let i = 0; i < count; i++) {
    const t = 0.3 + (0.7 * (i + rng() * 0.7)) / count;
    const base = t < 0.5 ? from.clone().lerp(mid, t * 2) : mid.clone().lerp(end, t * 2 - 1);
    const a = i * 2.4 + rng();
    const d = new Vector3(Math.cos(a) * 0.7, 0.72, Math.sin(a) * 0.7).lerp(bent, 0.3).normalize();
    grow(m, rng, base, d, length * (0.52 - t * 0.24), radius * 0.42, level - 1, g);
  }
}

/** Slim white trunk, often leaning, with a haze of fine dark twigs. */
export function buildBirch(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  const lean = new Vector3((rng() - 0.5) * 0.3, 1, (rng() - 0.5) * 0.3).normalize();
  const children = far ? [7, 4] : [10, 5, 4];
  grow(m, rng, new Vector3(0, -0.2, 0), lean, 6.8, 0.12, children.length, { trunk: BIRCH, twig: BIRCH_TWIG, levels: children.length, children });
  return m.build();
}

/** A dead standing trunk with broken limbs. */
export function buildSnag(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  const h = 4 + rng() * 3;
  const top = new Vector3((rng() - 0.5) * 0.7, h, (rng() - 0.5) * 0.7);
  m.tube(new Vector3(0, -0.3, 0), top, 0.2, 0.06, far ? 4 : 7, DEAD, SNOW);
  const limbs = far ? 4 : 11;
  for (let i = 0; i < limbs; i++) {
    const base = new Vector3().lerp(top, 0.3 + 0.65 * (i / limbs));
    const a = i * 2.4 + rng();
    const l = 0.3 + rng() * 0.8;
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

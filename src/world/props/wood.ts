import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { MeshBuilder } from './MeshBuilder';

const CUT = new Color(0xc79a62);
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A flat disc closing the end of a tube, facing `out`. */
function cap(m: MeshBuilder, at: Vector3, out: Vector3, radius: number, sides: number): void {
  const inside = at.clone().addScaledVector(out, -0.004);
  m.tube(inside, at.clone().addScaledVector(out, 0.001), radius, 0, sides, CUT);
}

/** A trimmed length of trunk along X, centred on its own axis. */
export function buildTimber(rng: Rng, half: number, radius: number, bark: number, stubs: number): BufferGeometry {
  const m = new MeshBuilder();
  const color = new Color(bark);
  const thin = radius * 0.86;
  m.tube(v(-half, 0, 0), v(half, 0, 0), radius, thin, 10, color);
  cap(m, v(-half, 0, 0), v(-1, 0, 0), radius * 0.97, 10);
  cap(m, v(half, 0, 0), v(1, 0, 0), thin * 0.97, 10);
  for (let i = 0; i < stubs; i++) {
    const x = half * (-0.7 + (1.5 * (i + rng() * 0.6)) / stubs), a = i * 2.4 + rng();
    const out = v(0.25, Math.cos(a), Math.sin(a));
    m.tube(v(x, 0, 0), v(x, 0, 0).addScaledVector(out, radius + 0.03 + rng() * 0.04), radius * 0.16, radius * 0.12, 5, color);
  }
  return m.build();
}

/** One round, standing on its cut face. */
export function buildRound(rng: Rng): BufferGeometry {
  const m = new MeshBuilder();
  const lean = (rng() - 0.5) * 0.02;
  m.tube(v(0, 0, 0), v(lean, 0.36, 0), 0.19, 0.182, 12, new Color(0x4a3b30));
  m.tube(v(lean, 0.358, 0), v(lean, 0.361, 0), 0.182, 0, 12, CUT);
  m.tube(v(0, 0.002, 0), v(0, -0.001, 0), 0.19, 0, 12, CUT);
  return m.build();
}

/** What is left standing. One metre tall and 0.2 m thick, stretched to suit each tree. */
export function buildStump(rng: Rng, bark: number): BufferGeometry {
  const m = new MeshBuilder();
  const color = new Color(bark);
  m.tube(v(0, -0.6, 0), v(0, 0.93, 0), 0.215, 0.2, 9, color);
  // The cut is never level: a sloping face with a splintered hinge.
  m.tube(v(0, 0.93, 0), v(0.05, 1, 0.02), 0.2, 0.1, 9, CUT);
  m.tube(v(0.05, 1, 0.02), v(0.05, 1.004, 0.02), 0.1, 0, 9, CUT);
  for (let i = 0; i < 4; i++) m.tube(v(0.1, 0.95, -0.1 + i * 0.06), v(0.12, 1.04 + rng() * 0.09, -0.1 + i * 0.06), 0.018, 0, 3, CUT);
  return m.build();
}

/** A loose armful of split sticks. */
export function buildKindling(rng: Rng): BufferGeometry {
  const m = new MeshBuilder();
  for (let i = 0; i < 9; i++) {
    const layer = Math.floor(i / 4), z = ((i % 4) - 1.5) * 0.045 + layer * 0.02;
    const y = 0.02 + layer * 0.034, turn = (rng() - 0.5) * 0.5, l = 0.16 + rng() * 0.05;
    const color = CUT.clone().multiplyScalar(0.7 + rng() * 0.5).lerp(new Color(0x4a3b30), rng() < 0.3 ? 0.6 : 0);
    const end = v(Math.cos(turn) * l, 0, Math.sin(turn) * l);
    m.tube(v(0, y, z).sub(end), v(0, y + (rng() - 0.5) * 0.02, z).add(end), 0.017, 0.013, 4, color);
  }
  return m.build();
}

const CHAR = new Color(0x17130f), STONES = [new Color(0x5c5f64), new Color(0x6a6763), new Color(0x4d5157)];

/** A ring of stones round whatever is burning, or what is left of it. */
export function buildCampfire(rng: Rng, state: 'sticks' | 'logs' | 'ashes'): BufferGeometry {
  const m = new MeshBuilder();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rng() * 0.2, r = 0.43 + rng() * 0.05, s = 0.075 + rng() * 0.045;
    const at = v(Math.cos(a) * r, -0.02, Math.sin(a) * r), color = STONES[i % 3];
    const lean = v((rng() - 0.5) * 0.04, s * 0.75, (rng() - 0.5) * 0.04);
    m.tube(at, at.clone().add(lean), s, s * 1.05, 7, color);
    m.tube(at.clone().add(lean), at.clone().add(lean).add(v(0, s * 0.45, 0)), s * 1.05, s * 0.35, 7, color);
    m.tube(at.clone().add(lean).add(v(0, s * 0.45, 0)), at.clone().add(lean).add(v(0, s * 0.5, 0)), s * 0.35, 0, 7, color);
  }
  if (state === 'ashes') {
    m.tube(v(0, 0, 0), v(0, 0.05, 0), 0.3, 0.05, 10, new Color(0x3a3836));
    for (let i = 0; i < 4; i++) {
      const a = rng() * 6, d = v(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14);
      m.tube(v(0, 0.045, 0).sub(d), v(0, 0.05, 0).add(d), 0.022, 0.012, 5, CHAR);
    }
    return m.build();
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.3, foot = v(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
    m.tube(foot, v(-Math.cos(a) * 0.04, 0.34 + rng() * 0.09, -Math.sin(a) * 0.04), 0.021, 0.012, 5, i % 3 ? CHAR : new Color(0x4a3322));
  }
  if (state === 'logs') {
    for (const [a, y] of [[0.5, 0.11], [2.1, 0.2], [3.9, 0.12]]) {
      const d = v(Math.cos(a) * 0.27, 0.03, Math.sin(a) * 0.27), at = v(-Math.sin(a) * 0.09, y, Math.cos(a) * 0.09);
      const from = at.clone().sub(d), to = at.clone().add(d), out = d.clone().normalize();
      m.tube(from, to, 0.085, 0.08, 9, CHAR);
      cap(m, from, out.clone().negate(), 0.083, 9);
      cap(m, to, out, 0.078, 9);
    }
  }
  return m.build();
}

/** What a burnt tree leaves standing: a black spike one metre tall at scale 1, stretched to fit. */
export function buildCharred(rng: Rng): BufferGeometry {
  const m = new MeshBuilder();
  const lean = v((rng() - 0.5) * 0.1, 1, (rng() - 0.5) * 0.1), mid = lean.clone().multiplyScalar(0.7);
  m.tube(v(0, -0.06, 0), mid, 0.15, 0.1, 8, CHAR);
  m.tube(mid, lean, 0.1, 0.012, 6, CHAR);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + rng(), from = lean.clone().multiplyScalar(0.3 + 0.09 * i), l = 0.16 + rng() * 0.3;
    m.tube(from, from.clone().add(v(Math.cos(a) * l, 0.03 + rng() * 0.05, Math.sin(a) * l)), 0.024, 0.006, 4, CHAR);
  }
  return m.build();
}

/** Black lumps and flakes lying in a patch of ash. */
export function buildCharcoal(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), ash = new Color(0x3a3836);
  m.tube(v(0, -0.02, 0), v(0, 0.02, 0), 0.3, 0.2, 11, ash);
  m.tube(v(0, 0.02, 0), v(0, 0.025, 0), 0.2, 0, 11, ash);
  for (let i = 0; i < 13; i++) {
    const a = rng() * 6.28, r = rng() * 0.36, turn = rng() * 6.28, l = 0.03 + rng() * 0.07, s = 0.018 + rng() * 0.026;
    const at = v(Math.cos(a) * r, s * 0.8 + 0.01, Math.sin(a) * r), d = v(Math.cos(turn) * l, (rng() - 0.5) * 0.03, Math.sin(turn) * l);
    const from = at.clone().sub(d), to = at.clone().add(d), out = d.clone().normalize();
    m.tube(from, to, s, s * 0.8, 5, CHAR);
    cap(m, from, out.clone().negate(), s, 5);
    cap(m, to, out, s * 0.8, 5);
  }
  return m.build();
}

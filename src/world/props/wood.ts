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

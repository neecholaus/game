import { Color, Vector3, type BufferGeometry } from 'three';
import type { Rng } from '../../core/random';
import { MeshBuilder } from './MeshBuilder';

/** A box with its corners given by a middle and full size, turned about the vertical. */
export function box(m: MeshBuilder, at: [number, number, number], size: [number, number, number], color: number | Color, turn = 0): void {
  const c = new Color(color), [w, h, d] = size.map((s) => s / 2), cos = Math.cos(turn), sin = Math.sin(turn);
  const p = (x: number, y: number, z: number) => new Vector3(at[0] + x * w * cos + z * d * sin, at[1] + y * h, at[2] - x * w * sin + z * d * cos);
  const face = (a: Vector3, b: Vector3, e: Vector3, f: Vector3, shade: number) => {
    const k = c.clone().multiplyScalar(shade);
    m.tri([a, b, e], [k, k, k]);
    m.tri([a, e, f], [k, k, k]);
  };
  face(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), 1.06);
  face(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), 1);
  face(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), 0.94);
  face(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), 0.97);
  face(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), 0.97);
}

/** A small tin case with a cross on the lid. */
export function buildKit(_: Rng): BufferGeometry {
  const m = new MeshBuilder();
  box(m, [0, 0.055, 0], [0.27, 0.11, 0.18], 0x8d2a22);
  box(m, [0, 0.072, 0], [0.276, 0.007, 0.186], 0x4a1712);
  box(m, [0, 0.112, 0], [0.1, 0.004, 0.032], 0xd9d2c1);
  box(m, [0, 0.112, 0], [0.032, 0.0045, 0.1], 0xd9d2c1);
  for (const s of [-1, 1]) box(m, [s * 0.075, 0.074, 0.093], [0.022, 0.03, 0.008], 0x9a968c);
  box(m, [0, 0.085, 0.1], [0.09, 0.012, 0.014], 0x3a3431);
  return m.build();
}

/** A roll of torn cloth, with its loose end trailing. */
export function buildBandage(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), cloth = new Color(0xb9ae97), shade = new Color(0x8f8570);
  m.tube(new Vector3(-0.05, 0.036, 0), new Vector3(0.05, 0.036, 0), 0.036, 0.036, 12, cloth);
  for (const s of [-1, 1]) {
    m.tube(new Vector3(s * 0.0495, 0.036, 0), new Vector3(s * 0.051, 0.036, 0), 0.036, 0.004, 12, shade);
  }
  box(m, [0.004, 0.005, 0.062], [0.098, 0.005, 0.1], cloth, (rng() - 0.5) * 0.3);
  return m.build();
}

/** A single cartridge lying on its side. */
export function buildBullets(): BufferGeometry {
  const m = new MeshBuilder(), y = 0.008;
  m.tube(new Vector3(-0.014, y, 0), new Vector3(0.01, y, 0), 0.006, 0.006, 8, new Color(0xc09a4c));
  m.tube(new Vector3(0.01, y, 0), new Vector3(0.021, y, 0), 0.0055, 0.002, 8, new Color(0x9b5b3a));
  return m.build();
}

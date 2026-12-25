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

/** A few rounds of a belt, lying flat. */
export function buildBelt(): BufferGeometry {
  const m = new MeshBuilder(), brass = new Color(0xb8924a), steel = new Color(0x3a3d40);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.015, z = Math.sin(i * 0.7) * 0.012;
    m.tube(new Vector3(x, 0.008, z - 0.025), new Vector3(x, 0.008, z + 0.018), 0.006, 0.0058, 8, brass);
    m.tube(new Vector3(x, 0.008, z + 0.018), new Vector3(x, 0.008, z + 0.033), 0.0045, 0.001, 8, new Color(0x9b5b3a));
    m.tube(new Vector3(x, 0.008, z - 0.012), new Vector3(x, 0.008, z + 0.004), 0.0068, 0.0068, 8, steel);
  }
  return m.build();
}

/** Three long rounds in a clip, on their sides. */
export function buildCartridges(): BufferGeometry {
  const m = new MeshBuilder(), brass = new Color(0xb8924a);
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 0.017;
    m.tube(new Vector3(-0.035, 0.009, z), new Vector3(0.012, 0.009, z), 0.0075, 0.0072, 8, brass);
    m.tube(new Vector3(0.012, 0.009, z), new Vector3(0.019, 0.009, z), 0.0072, 0.0048, 8, brass);
    m.tube(new Vector3(0.019, 0.009, z), new Vector3(0.043, 0.009, z), 0.0047, 0.001, 8, new Color(0x9b5b3a));
  }
  box(m, [-0.033, 0.009, 0], [0.006, 0.02, 0.054], 0x2d2f33);
  return m.build();
}

/** A tin with a faded label. */
export function buildTin(rng: Rng): BufferGeometry {
  const m = new MeshBuilder(), metal = new Color(0x9a9d9f), label = new Color(rng() < 0.5 ? 0x8a3b2c : 0x4f6b4c);
  m.tube(new Vector3(0, 0, 0), new Vector3(0, 0.012, 0), 0.041, 0.04, 14, metal);
  m.tube(new Vector3(0, 0.012, 0), new Vector3(0, 0.094, 0), 0.0385, 0.0385, 14, label);
  m.tube(new Vector3(0, 0.05, 0), new Vector3(0, 0.066, 0), 0.0388, 0.0388, 14, new Color(0xcfc5a8));
  m.tube(new Vector3(0, 0.094, 0), new Vector3(0, 0.106, 0), 0.04, 0.041, 14, metal);
  m.tube(new Vector3(0, 0.102, 0), new Vector3(0, 0.103, 0), 0.04, 0.002, 14, metal);
  return m.build();
}

/** A squat grey battery with two posts, red and black. */
export function buildBattery(): BufferGeometry {
  const m = new MeshBuilder();
  box(m, [0, 0.085, 0], [0.26, 0.17, 0.16], 0x3b4046);
  box(m, [0, 0.175, 0], [0.27, 0.02, 0.17], 0x24272b);
  box(m, [0, 0.09, 0.081], [0.16, 0.07, 0.003], 0xc2a24a);
  m.tube(new Vector3(-0.08, 0.18, 0), new Vector3(-0.08, 0.215, 0), 0.016, 0.014, 8, new Color(0x9e2f26));
  m.tube(new Vector3(0.08, 0.18, 0), new Vector3(0.08, 0.215, 0), 0.016, 0.014, 8, new Color(0x15171a));
  box(m, [0, 0.205, 0], [0.09, 0.012, 0.02], 0x6d5a42);
  return m.build();
}

/** A dented red can with a spout and a handle. */
export function buildFuel(): BufferGeometry {
  const m = new MeshBuilder(), red = 0x9c2b20, dark = new Color(0x22252a);
  box(m, [0, 0.15, 0], [0.24, 0.29, 0.13], red);
  box(m, [0, 0.15, 0], [0.2, 0.2, 0.142], 0x84241b);
  box(m, [0, 0.305, 0], [0.2, 0.025, 0.1], red);
  m.tube(new Vector3(-0.06, 0.31, 0), new Vector3(-0.055, 0.36, 0), 0.009, 0.009, 6, dark);
  m.tube(new Vector3(0.05, 0.31, 0), new Vector3(0.045, 0.36, 0), 0.009, 0.009, 6, dark);
  m.tube(new Vector3(-0.06, 0.36, 0), new Vector3(0.05, 0.36, 0), 0.011, 0.011, 6, dark);
  m.tube(new Vector3(0.08, 0.3, 0), new Vector3(0.125, 0.37, 0), 0.019, 0.015, 8, dark);
  return m.build();
}

/** A spark plug: white china, a steel nut and a thread. */
export function buildPlug(): BufferGeometry {
  const m = new MeshBuilder(), steel = new Color(0x8d9296), y = 0.014;
  m.tube(new Vector3(-0.045, y, 0), new Vector3(-0.036, y, 0), 0.0045, 0.0045, 8, steel);
  m.tube(new Vector3(-0.036, y, 0), new Vector3(0, y, 0), 0.0065, 0.009, 10, new Color(0xe6e2d8));
  m.tube(new Vector3(0, y, 0), new Vector3(0.012, y, 0), 0.0135, 0.0135, 6, steel);
  m.tube(new Vector3(0.012, y, 0), new Vector3(0.034, y, 0), 0.0085, 0.0085, 8, new Color(0x5e6265));
  return m.build();
}

/** A fat glass fuse with brass ends. */
export function buildFuse(): BufferGeometry {
  const m = new MeshBuilder(), brass = new Color(0xc09a4c), y = 0.022;
  m.tube(new Vector3(-0.07, y, 0), new Vector3(-0.045, y, 0), 0.021, 0.021, 10, brass);
  m.tube(new Vector3(-0.045, y, 0), new Vector3(0.045, y, 0), 0.0175, 0.0175, 10, new Color(0x9fb8b8));
  m.tube(new Vector3(0.045, y, 0), new Vector3(0.07, y, 0), 0.021, 0.021, 10, brass);
  box(m, [0, y, 0.0178], [0.05, 0.018, 0.002], 0xb23a2e);
  return m.build();
}

/** A telephone-shaped handset with its cord coiled under it. */
export function buildHandset(): BufferGeometry {
  const m = new MeshBuilder(), black = new Color(0x1d1f22), cord = new Color(0x33363a);
  m.tube(new Vector3(-0.08, 0.045, 0), new Vector3(0.08, 0.045, 0), 0.016, 0.016, 8, black);
  for (const s of [-1, 1]) m.tube(new Vector3(s * 0.085, 0.052, 0), new Vector3(s * 0.085, 0.008, 0), 0.024, 0.032, 10, black);
  const at = (t: number) => new Vector3(Math.cos(t * 14) * 0.03 + 0.02, 0.008 + 0.003 * Math.sin(t * 40), 0.055 + Math.sin(t * 14) * 0.03 + t * 0.03);
  for (let i = 0; i < 26; i++) m.tube(at(i / 26), at((i + 1) / 26), 0.005, 0.005, 5, cord);
  return m.build();
}

/** A road flare that has not been struck, lying on its side. */
export function buildFlare(): BufferGeometry {
  const m = new MeshBuilder(), y = 0.014;
  m.tube(new Vector3(-0.12, y, 0), new Vector3(0.1, y, 0), 0.0125, 0.0125, 9, new Color(0xa3281c));
  m.tube(new Vector3(0.095, y, 0), new Vector3(0.135, y, 0), 0.0138, 0.0138, 9, new Color(0x2a2523));
  return m.build();
}

/** A small padded coat, folded, with its hood on top. */
export function buildCoat(_: Rng): BufferGeometry {
  const m = new MeshBuilder(), blue = 0x2f6f9a;
  box(m, [0, 0.03, 0], [0.34, 0.06, 0.26], blue); box(m, [0.01, 0.075, 0.005], [0.31, 0.035, 0.23], 0x3a7ba6); box(m, [-0.08, 0.105, 0.02], [0.14, 0.03, 0.17], blue, 0.2);
  box(m, [-0.08, 0.115, 0.1], [0.16, 0.035, 0.03], 0xcfc3a8, 0.2); box(m, [0.06, 0.095, 0], [0.012, 0.006, 0.23], 0xd8c23a);
  return m.build();
}

import { Color, IcosahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { Noise } from '../../core/noise';
import type { Rng } from '../../core/random';
import { MeshBuilder } from './MeshBuilder';

const SNOW = new Color(0xdfe8f2);
const STONE = [new Color(0x74787f), new Color(0x807e7c), new Color(0x6a7078)];

/** A noisy ball sliced by random planes: flat broken faces, worn edges. */
export function buildRock(rng: Rng, detail: number): BufferGeometry {
  const m = new MeshBuilder();
  const noise = new Noise(Math.floor(rng() * 1e9));
  const squash = 0.68 + rng() * 0.25;
  const cuts = Array.from({ length: 9 }, () => ({
    n: new Vector3(rng() * 2 - 1, rng() * 1.5 - 0.4, rng() * 2 - 1).normalize(),
    d: 0.62 + rng() * 0.26,
  }));
  const shape = (v: Vector3) => {
    const p = v.clone().multiplyScalar(1 + 0.2 * noise.fbm(v.x * 0.8 + v.y * 0.7, v.z * 0.8 - v.y * 0.6, 2));
    for (const { n, d } of cuts) {
      const over = p.dot(n) - d;
      if (over > 0) p.addScaledVector(n, -over * 0.9);
    }
    p.addScaledVector(v, 0.05 * noise.fbm(v.x * 3 + v.y, v.z * 3 - v.y, 2));
    p.y *= squash;
    return p;
  };

  const base = new IcosahedronGeometry(1, detail).getAttribute('position');
  const points: Vector3[] = [], faces: Vector3[] = [];
  const smooth = new Map<string, Vector3>();
  const key = (i: number) => `${base.getX(i).toFixed(3)},${base.getY(i).toFixed(3)},${base.getZ(i).toFixed(3)}`;
  for (let i = 0; i < base.count; i++) points.push(shape(new Vector3().fromBufferAttribute(base, i)));
  for (let i = 0; i < base.count; i += 3) {
    const cross = points[i + 1].clone().sub(points[i]).cross(points[i + 2].clone().sub(points[i]));
    for (let k = 0; k < 3; k++) {
      const sum = smooth.get(key(i + k)) ?? new Vector3();
      smooth.set(key(i + k), sum.add(cross));
    }
    faces.push(cross.clone().normalize());
  }
  const color = STONE[Math.floor(rng() * 3)];
  for (let i = 0; i < base.count; i += 3) {
    const n = [0, 1, 2].map((k) => smooth.get(key(i + k))!.clone().normalize().lerp(faces[i / 3], 0.25).normalize()) as [Vector3, Vector3, Vector3];
    m.tri([points[i], points[i + 1], points[i + 2]], [color, color, color], n);
  }
  return m.build();
}

export function buildTwigs(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  const colors = [new Color(0x5b3b32), new Color(0x4a3a34), new Color(0x6a4a3a)];
  if (far) return distantTwigs(m, rng, colors[0]);
  const stems = 12;
  for (let i = 0; i < stems; i++) {
    const a = rng() * Math.PI * 2;
    const h = 0.4 + rng() * 0.6;
    const lean = 0.15 + rng() * 0.45;
    const base = new Vector3(Math.cos(a) * 0.1, -0.1, Math.sin(a) * 0.1);
    const mid = new Vector3(Math.cos(a) * lean * 0.45, h * 0.55, Math.sin(a) * lean * 0.45);
    const top = new Vector3(Math.cos(a) * lean, h, Math.sin(a) * lean);
    const c = colors[i % 3];
    m.tube(base, mid, 0.013, 0.01, 3, c, SNOW);
    m.tube(mid, top, 0.01, 0.003, 3, c);
    m.tube(mid, mid.clone().add(new Vector3((rng() - 0.5) * 0.4, 0.25, (rng() - 0.5) * 0.4)), 0.007, 0.002, 3, c);
  }
  return m.build();
}

function distantTwigs(m: MeshBuilder, rng: Rng, color: Color): BufferGeometry {
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2;
    const tip = new Vector3(Math.cos(a) * 0.4, 0.5 + rng() * 0.5, Math.sin(a) * 0.4);
    const w = new Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.025);
    m.tri([w.clone().negate(), tip, w], [color, color, color]);
  }
  return m.build();
}

export function buildGrass(rng: Rng, far: boolean): BufferGeometry {
  const m = new MeshBuilder();
  const root = new Color(0x7a6a4c);
  const tipC = new Color(0xb9a679);
  const up = new Vector3(0, 1, 0);
  const blades = far ? 6 : 16;
  for (let i = 0; i < blades; i++) {
    const a = rng() * Math.PI * 2;
    const r = rng() * 0.14;
    const h = 0.22 + rng() * 0.36;
    const bend = 0.08 + rng() * 0.26;
    const o = new Vector3(Math.cos(a) * r, -0.06, Math.sin(a) * r);
    const w = new Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(far ? 0.02 : 0.011);
    const tip = o.clone().add(new Vector3(Math.cos(a) * bend, h, Math.sin(a) * bend));
    m.tri([o.clone().sub(w), tip, o.clone().add(w)], [root, tipC, root], [up, up, up]);
  }
  return m.build();
}
